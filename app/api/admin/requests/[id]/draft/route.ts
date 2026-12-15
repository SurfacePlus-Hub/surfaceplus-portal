import { draftQuotesEnabled } from "@/lib/policy";
import { createDraftSaleOrder, odooRead } from "@/lib/odoo";
import { json, requireStaff } from "@/lib/session";
import { sql } from "@/lib/db";
import { requestLines } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  if (!draftQuotesEnabled()) return json({ error: "Draft quotations are turned off." }, 403);
  const { id } = await context.params;
  const rows = await sql<{ company_id: string; job_label: string; odoo_draft_name: string | null }>(
    "select company_id, job_label, odoo_draft_name from order_requests where id = $1 and sample = false",
    [id],
  );
  const row = rows[0];
  const partner = row?.company_id.match(/^odoo:(\d+)$/);
  if (!row || !partner) return json({ error: "This request isn't linked to an Odoo customer." }, 400);
  if (row.odoo_draft_name) return json({ name: row.odoo_draft_name });
  const lines = await requestLines(id);
  const orderLines = [];
  for (const line of lines) {
    if (!line.sku) return json({ error: "A line has no SKU. Build the quote in Odoo." }, 422);
    const products = await odooRead<Array<{ id: number }>>("product.product", "search_read", [[["default_code", "=", line.sku]]], {
      fields: ["id"],
      limit: 1,
    });
    const product = products[0];
    if (!product) return json({ error: "A material didn't match a product. Build the quote in Odoo." }, 422);
    orderLines.push({
      productId: product.id,
      name: line.description,
      qty: Number(line.qty),
      priceUnit: (line.lastUnitPriceCents ?? 0) / 100,
    });
  }
  try {
    const created = await createDraftSaleOrder({
      partnerId: Number(partner[1]),
      clientOrderRef: row.job_label,
      note: `Portal request ${id}. Confirm pricing and the date before sending this quote. Do not confirm the order from the portal.`,
      lines: orderLines,
    });
    await sql("update order_requests set odoo_draft_name = $2 where id = $1", [id, created.name]);
    return json({ name: created.name });
  } catch {
    return json({ error: "Odoo did not create a draft. Build the quote in Odoo." }, 502);
  }
}
