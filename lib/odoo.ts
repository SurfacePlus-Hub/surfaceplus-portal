import "server-only";
import { sha256 } from "@/lib/hash";
import { draftQuotesEnabled } from "@/lib/policy";

const READ_METHODS = new Set(["search_read", "read", "fields_get", "search", "search_count"]);
const authCache = globalThis as unknown as { odooAuth?: { mark: string; uid: number } };

function baseUrl(): string {
  return (process.env.ODOO_URL?.trim() || "https://surfaceplus.odoo.com").replace(/\/$/, "");
}

function credentials(): { db: string; username: string; apiKey: string } {
  const db = process.env.ODOO_DB?.trim() ?? "";
  const username = process.env.ODOO_USERNAME?.trim() ?? "";
  const apiKey = process.env.ODOO_API_KEY?.trim() ?? "";
  if (!db || !username || !apiKey) throw new Error("odoo_not_configured");
  return { db, username, apiKey };
}

async function rpc<T>(service: string, method: string, args: unknown[]): Promise<T> {
  const response = await fetch(`${baseUrl()}/jsonrpc`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "call", id: 1, params: { service, method, args } }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("odoo_http");
  const body = (await response.json()) as { result?: T; error?: unknown };
  if (body.error || body.result === undefined) throw new Error("odoo_rpc");
  return body.result;
}

async function uid(): Promise<{ db: string; apiKey: string; uid: number }> {
  const creds = credentials();
  const mark = sha256(`${creds.db}|${creds.username}|${creds.apiKey}`);
  if (!authCache.odooAuth || authCache.odooAuth.mark !== mark) {
    const id = await rpc<number | false>("common", "authenticate", [creds.db, creds.username, creds.apiKey, {}]);
    if (!id) throw new Error("odoo_auth");
    authCache.odooAuth = { mark, uid: id };
  }
  return { db: creds.db, apiKey: creds.apiKey, uid: authCache.odooAuth.uid };
}

export async function odooRead<T>(
  model: string,
  method: string,
  args: unknown[],
  kwargs: Record<string, unknown> = {},
): Promise<T> {
  if (!READ_METHODS.has(method)) throw new Error("odoo_method_blocked");
  const session = await uid();
  return rpc<T>("object", "execute_kw", [session.db, session.uid, session.apiKey, model, method, args, kwargs]);
}

export async function createDraftSaleOrder(input: {
  partnerId: number;
  clientOrderRef: string;
  note: string;
  lines: { productId: number; name: string; qty: number; priceUnit: number }[];
}): Promise<{ name: string }> {
  if (!draftQuotesEnabled()) throw new Error("draft_quotes_disabled");
  const session = await uid();
  const id = await rpc<number>("object", "execute_kw", [
    session.db,
    session.uid,
    session.apiKey,
    "sale.order",
    "create",
    [
      {
        partner_id: input.partnerId,
        client_order_ref: input.clientOrderRef.slice(0, 200),
        note: input.note.slice(0, 2000),
        order_line: input.lines.map((line) => [
          0,
          0,
          {
            product_id: line.productId,
            name: line.name.slice(0, 300),
            product_uom_qty: line.qty,
            price_unit: line.priceUnit,
          },
        ]),
      },
    ],
    {},
  ]);
  const rows = await odooRead<Array<{ name?: string }>>("sale.order", "read", [[id], ["name"]]);
  return { name: rows[0]?.name || `draft ${id}` };
}
