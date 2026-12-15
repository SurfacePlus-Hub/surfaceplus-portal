import "server-only";
import { sql } from "@/lib/db";
import { randomToken } from "@/lib/hash";
import { odooConfigured } from "@/lib/policy";
import type { CatalogItem, DraftLine } from "@/lib/types";

export type { DraftLine };

export type StoredRequest = {
  id: string;
  company_id: string;
  company_name: string;
  contact_name: string;
  contact_email: string;
  job_label: string;
  requested_date: string | null;
  method: string;
  notes: string;
  status: string;
  notification_status: string;
  staff_note: string;
  source_order_number: string | null;
  created_at: string;
};

export async function listRequests(): Promise<StoredRequest[]> {
  return sql<StoredRequest>(
    `select id, company_id, company_name, contact_name, contact_email, job_label, requested_date, method,
            notes, status, notification_status, staff_note, source_order_number, created_at::text
     from order_requests
     where ($1::boolean = false or sample = false)
     order by created_at desc
     limit 100`,
    [odooConfigured()],
  );
}

export async function requestLines(requestId: string): Promise<DraftLine[]> {
  return sql<DraftLine>(
    `select product_id as "productId", sku, description, qty, unit, last_unit_price_cents as "lastUnitPriceCents"
     from order_request_lines where request_id = $1`,
    [requestId],
  );
}

export async function createRequest(input: {
  companyId: string;
  companyName: string;
  contactId: string;
  contactName: string;
  contactEmail: string;
  jobLabel: string;
  requestedDate: string | null;
  method: string;
  notes: string;
  sourceOrderNumber: string | null;
  lines: DraftLine[];
  notificationStatus: string;
}): Promise<string> {
  const id = `req_${randomToken().slice(0, 12)}`;
  await sql(
    `insert into order_requests (
       id, company_id, company_name, contact_id, contact_name, contact_email, job_label, requested_date,
       method, notes, notification_status, source_order_number, sample
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      id,
      input.companyId,
      input.companyName,
      input.contactId,
      input.contactName,
      input.contactEmail,
      input.jobLabel,
      input.requestedDate,
      input.method,
      input.notes,
      input.notificationStatus,
      input.sourceOrderNumber,
      !odooConfigured(),
    ],
  );
  for (const line of input.lines) {
    await sql(
      `insert into order_request_lines (id, request_id, product_id, sku, description, qty, unit, last_unit_price_cents)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [randomToken(), id, line.productId, line.sku, line.description, line.qty, line.unit, line.lastUnitPriceCents],
    );
  }
  return id;
}

export async function updateRequest(id: string, status: string, staffNote: string): Promise<void> {
  await sql(
    `update order_requests set status = $2, staff_note = $3
     where id = $1 and ($4::boolean = false or sample = false)`,
    [id, status, staffNote, odooConfigured()],
  );
}

export async function listUsual(companyId: string): Promise<{ id: string; name: string; lines: DraftLine[] }[]> {
  const lists = await sql<{ id: string; name: string }>(
    "select id, name from usual_lists where company_id = $1 order by name",
    [companyId],
  );
  const result = [];
  for (const list of lists) {
    const lines = await sql<DraftLine>(
      `select product_id as "productId", sku, description, qty, unit, null::int as "lastUnitPriceCents"
       from usual_list_lines where list_id = $1`,
      [list.id],
    );
    result.push({ ...list, lines });
  }
  return result;
}

export const MAX_USUAL_LISTS = 20;
export const MAX_LIST_LINES = 40;
export const MAX_OPEN_DRAFTS = 10;

function shortField(value: string | null | undefined, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export async function countUsual(companyId: string): Promise<number> {
  const rows = await sql<{ count: string }>("select count(*)::text as count from usual_lists where company_id = $1", [
    companyId,
  ]);
  return Number(rows[0]?.count ?? 0);
}

export async function saveUsual(companyId: string, name: string, lines: DraftLine[]): Promise<string> {
  const id = `list_${randomToken().slice(0, 12)}`;
  await sql("insert into usual_lists (id, company_id, name) values ($1, $2, $3)", [id, companyId, shortField(name, 80)]);
  for (const line of lines.slice(0, MAX_LIST_LINES)) {
    await sql(
      `insert into usual_list_lines (id, list_id, product_id, sku, description, qty, unit)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        randomToken(),
        id,
        line.productId,
        shortField(line.sku, 64),
        shortField(line.description, 240),
        line.qty,
        shortField(line.unit, 20),
      ],
    );
  }
  return id;
}

export async function deleteUsual(companyId: string, listId: string): Promise<void> {
  const owned = await sql("select id from usual_lists where id = $1 and company_id = $2", [listId, companyId]);
  if (!owned.length) return;
  await sql("delete from usual_list_lines where list_id = $1", [listId]);
  await sql("delete from usual_lists where id = $1 and company_id = $2", [listId, companyId]);
}

export async function countDrafts(contactId: string): Promise<number> {
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from reorder_drafts where contact_id = $1",
    [contactId],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function saveDraft(input: {
  companyId: string;
  contactId: string;
  sourceLabel: string;
  lines: DraftLine[];
}): Promise<string | null> {
  if ((await countDrafts(input.contactId)) >= MAX_OPEN_DRAFTS) return null;
  const id = `draft_${randomToken().slice(0, 12)}`;
  const lines = input.lines.slice(0, MAX_LIST_LINES).map((line) => ({
    ...line,
    sku: shortField(line.sku, 64),
    description: shortField(line.description, 240),
    unit: shortField(line.unit, 20),
  }));
  await sql(
    "insert into reorder_drafts (id, company_id, contact_id, source_label, payload) values ($1,$2,$3,$4,$5)",
    [id, input.companyId, input.contactId, shortField(input.sourceLabel, 40), JSON.stringify(lines)],
  );
  return id;
}

export async function handoffNotice(contactId: string, question: string): Promise<"same" | "recent" | "none"> {
  const rows = await sql<{ question: string }>(
    `select question from handoffs
     where contact_id = $1 and created_at > now() - interval '15 minutes'
     order by created_at desc limit 20`,
    [contactId],
  );
  if (!rows.length) return "none";
  const needle = question.trim().slice(0, 500);
  if (rows.some((row) => row.question.trim().slice(0, 500) === needle)) return "same";
  return "recent";
}

export async function readDraft(companyId: string, draftId: string): Promise<{ sourceLabel: string; lines: DraftLine[] } | null> {
  const rows = await sql<{ source_label: string; payload: string }>(
    "select source_label, payload from reorder_drafts where id = $1 and company_id = $2",
    [draftId, companyId],
  );
  const row = rows[0];
  if (!row) return null;
  const lines = JSON.parse(row.payload) as DraftLine[];
  if (!Array.isArray(lines)) return null;
  return { sourceLabel: row.source_label, lines };
}

export async function listHandoffs(): Promise<
  { id: string; contact_name: string; company_name: string; question: string; status: string; created_at: string }[]
> {
  return sql(
    `select id, contact_name, company_name, question, status, created_at::text
     from handoffs
     where ($1::boolean = false or sample = false)
     order by created_at desc limit 50`,
    [odooConfigured()],
  );
}

export async function createHandoff(input: {
  companyId: string | null;
  contactId: string;
  contactName: string;
  companyName: string;
  question: string;
}): Promise<void> {
  await sql(
    `insert into handoffs (id, company_id, contact_id, contact_name, company_name, question, sample)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [
      `hand_${randomToken().slice(0, 12)}`,
      input.companyId,
      input.contactId,
      input.contactName,
      input.companyName,
      input.question,
      !odooConfigured(),
    ],
  );
}

export async function closeHandoff(id: string): Promise<void> {
  await sql("update handoffs set status = 'handled' where id = $1", [id]);
}

export async function tooManyChats(contactId: string): Promise<boolean> {
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from chat_messages
     where contact_id = $1 and created_at > now() - interval '10 minutes'`,
    [contactId],
  );
  return Number(rows[0]?.count ?? 0) >= 30;
}

export async function rememberChat(contactId: string, companyId: string | null, role: string, body: string): Promise<void> {
  await sql("insert into chat_messages (id, contact_id, company_id, role, body) values ($1,$2,$3,$4,$5)", [
    randomToken(),
    contactId,
    companyId,
    role,
    body,
  ]);
  await sql(
    `delete from chat_messages where contact_id = $1 and id not in (
       select id from chat_messages where contact_id = $1 order by created_at desc limit 40
     )`,
    [contactId],
  );
}

export async function recentChat(contactId: string): Promise<{ role: string; body: string }[]> {
  const rows = await sql<{ role: string; body: string }>(
    "select role, body from chat_messages where contact_id = $1 order by created_at desc limit 30",
    [contactId],
  );
  return rows.reverse();
}

export function priceLines(catalog: CatalogItem[], incoming: { productId?: string; qty: number }[]): DraftLine[] | null {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const lines: DraftLine[] = [];
  for (const line of incoming) {
    const item = line.productId ? byId.get(line.productId) : undefined;
    if (!item) return null;
    if (!Number.isFinite(line.qty) || line.qty <= 0 || line.qty > 100000) return null;
    lines.push({
      productId: item.id,
      sku: item.sku,
      description: item.description,
      qty: Math.round(line.qty * 100) / 100,
      unit: item.unit,
      lastUnitPriceCents: item.lastUnitPriceCents,
    });
  }
  return lines.length && lines.length <= 40 ? lines : null;
}
