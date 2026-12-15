import "server-only";
import { catalogFrom, jobsFromOrders } from "@/lib/catalog";
import { sql } from "@/lib/db";
import { factDate } from "@/lib/format";
import { assertCustomerSafe } from "@/lib/safety";
import { describeStage, presentTiming, stageLabel } from "@/lib/stages";
import type { CatalogItem, CompanyOption, FulfillmentMethod, InvoiceState, JobOption, PortalLine, PortalOrder, StageId } from "@/lib/types";

type OrderRow = {
  id: string;
  company_id: string;
  number: string;
  stage: StageId;
  method: string | null;
  expected_on: unknown;
  delivered_on: unknown;
  invoice: InvoiceState;
  open_balance_cents: number;
  total_cents: number;
  has_photos: boolean | string;
  placed_on: unknown;
  stage_note: string | null;
  job_name: string | null;
  address: string | null;
  city: string | null;
};

type LineRow = {
  id: string;
  order_id: string;
  product_id: string | null;
  sku: string | null;
  description: string;
  qty: number;
  unit: string;
  unit_price_cents: number;
};

function isoDate(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const match = String(value).match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : null;
}

function methodOf(value: string | null): FulfillmentMethod | null {
  return value === "delivery" || value === "pickup" ? value : null;
}

function photosOn(value: boolean | string): boolean {
  return value === true || value === "t" || value === "true";
}

async function loadOrders(companyId: string): Promise<PortalOrder[]> {
  const rows = await sql<OrderRow>(
    `select o.id, o.company_id, o.number, o.stage, o.method, o.expected_on, o.delivered_on, o.invoice,
            o.open_balance_cents, o.total_cents, o.has_photos, o.placed_on, o.stage_note,
            j.name as job_name, j.address, j.city
     from orders o
     left join jobs j on j.id = o.job_id
     where o.company_id = $1
     order by case when o.stage = 'delivered' then 1 else 0 end, o.placed_on desc`,
    [companyId],
  );
  if (!rows.length) return [];
  const lines = await sql<LineRow>(
    `select l.id, l.order_id, l.product_id, p.sku, l.description, l.qty, l.unit, l.unit_price_cents
     from order_lines l
     left join products p on p.id = l.product_id
     where l.order_id in (select id from orders where company_id = $1)`,
    [companyId],
  );
  return rows.map((row) => {
    const stage = row.stage;
    const method = methodOf(row.method);
    const timing = presentTiming({
      stage,
      expectedIso: isoDate(row.expected_on),
      deliveredIso: isoDate(row.delivered_on),
    });
    const portalLines: PortalLine[] = lines
      .filter((line) => line.order_id === row.id)
      .map((line) => ({
        id: line.id,
        productId: line.product_id,
        sku: line.sku,
        description: line.description,
        qty: Number(line.qty),
        unit: line.unit,
        unitPriceCents: Number(line.unit_price_cents),
      }));
    const order: PortalOrder = {
      id: row.id,
      number: row.number,
      companyId: row.company_id,
      jobName: row.job_name || "Job",
      jobAddress: [row.address, row.city].filter(Boolean).join(", "),
      stage,
      stageLabel: stageLabel(stage, method),
      stageDetail: describeStage({ stage, expectedLabel: timing.expectedLabel, method, note: row.stage_note }),
      expectedLabel: timing.expectedLabel,
      deliveredLabel: timing.deliveredLabel,
      method,
      invoice: row.invoice,
      openBalanceCents: Number(row.open_balance_cents),
      totalCents: Number(row.total_cents),
      totalCaption: stage === "quoting" || stage === "quote_sent" ? "Quoted total" : "Order total",
      photosHref: photosOn(row.has_photos) ? `/photos/${row.id}` : null,
      lines: portalLines,
      placedOnLabel: factDate(isoDate(row.placed_on)),
    };
    assertCustomerSafe(order);
    return order;
  });
}

export const sampleSource = {
  mode: "sample" as const,
  listOrders: loadOrders,
  async getOrder(companyId: string, orderId: string): Promise<PortalOrder | null> {
    const orders = await loadOrders(companyId);
    return orders.find((order) => order.id === orderId) ?? null;
  },
  async searchProducts(companyId: string, query: string): Promise<CatalogItem[]> {
    return catalogFrom(await loadOrders(companyId), query);
  },
  async listJobs(companyId: string): Promise<JobOption[]> {
    const rows = await sql<{ id: string; name: string; address: string; city: string }>(
      "select id, name, address, city from jobs where company_id = $1 order by name",
      [companyId],
    );
    if (rows.length) {
      return rows.map((row) => ({
        id: row.id,
        label: row.name,
        address: [row.address, row.city].filter(Boolean).join(", "),
      }));
    }
    return jobsFromOrders(await loadOrders(companyId));
  },
  async listCompanies(): Promise<CompanyOption[]> {
    return sql<CompanyOption>("select id, name from companies order by name");
  },
};
