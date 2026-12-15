import "server-only";
import { catalogFrom, jobsFromOrders } from "@/lib/catalog";
import { shopSignalsFor } from "@/lib/clickup";
import { mapOrders, type RawInvoice, type RawLine, type RawOrder, type RawPartner, type RawPicking, type RawProduct } from "@/lib/map-order";
import { odooRead } from "@/lib/odoo";
import type { CatalogItem, CompanyOption, JobOption, PortalOrder } from "@/lib/types";

const orderCache = globalThis as unknown as { liveOrders?: Map<string, { at: number; orders: PortalOrder[] }> };

function partnerId(companyId: string): number | null {
  const match = companyId.match(/^odoo:(\d+)$/);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function readOrders(companyId: string): Promise<PortalOrder[]> {
  const id = partnerId(companyId);
  if (!id) return [];
  orderCache.liveOrders ??= new Map();
  const hit = orderCache.liveOrders.get(companyId);
  if (hit && Date.now() - hit.at < 45_000) return hit.orders;
  const domain = [
    ["partner_id", "child_of", id],
    ["state", "!=", "cancel"],
  ];
  const fields = ["name", "state", "date_order", "commitment_date", "client_order_ref", "partner_shipping_id", "amount_total"];
  let orders: RawOrder[];
  try {
    orders = await odooRead<RawOrder[]>("sale.order", "search_read", [domain], {
      fields,
      limit: 80,
      order: "date_order desc",
    });
  } catch {
    orders = await odooRead<RawOrder[]>("sale.order", "search_read", [domain], {
      fields: fields.filter((field) => field !== "commitment_date"),
      limit: 80,
      order: "date_order desc",
    });
  }
  const ids = orders.map((order) => order.id);
  const numbers = orders.map((order) => order.name);
  const [lines, pickings, invoices, partners] = await Promise.all([
    ids.length
      ? odooRead<RawLine[]>("sale.order.line", "search_read", [[["order_id", "in", ids]]], {
          fields: ["order_id", "name", "product_id", "product_uom_qty", "product_uom", "price_unit", "price_subtotal", "display_type"],
          limit: 500,
        })
      : Promise.resolve([]),
    ids.length
      ? odooRead<RawPicking[]>("stock.picking", "search_read", [
          ["|", ["sale_id", "in", ids], ["origin", "in", numbers]],
        ], {
          fields: ["sale_id", "origin", "state", "picking_type_code", "scheduled_date", "date_done"],
          limit: 200,
        }).catch(() =>
          odooRead<RawPicking[]>("stock.picking", "search_read", [[["origin", "in", numbers]]], {
            fields: ["origin", "state", "picking_type_code", "scheduled_date", "date_done"],
            limit: 200,
          }),
        )
      : Promise.resolve([]),
    numbers.length
      ? odooRead<RawInvoice[]>("account.move", "search_read", [
          [
            ["move_type", "=", "out_invoice"],
            ["state", "=", "posted"],
            ["invoice_origin", "in", numbers],
          ],
        ], {
          fields: ["invoice_origin", "payment_state", "amount_residual", "state", "move_type"],
          limit: 200,
        })
      : Promise.resolve([]),
    Promise.resolve([] as RawPartner[]),
  ]);
  const shippingIds = [...new Set(orders.map((order) => (Array.isArray(order.partner_shipping_id) ? order.partner_shipping_id[0] : 0)).filter(Boolean))];
  const partnerRows = shippingIds.length
    ? await odooRead<RawPartner[]>("res.partner", "read", [shippingIds, ["name", "street", "street2", "city"]])
    : [];
  const productIds = [...new Set(lines.map((line) => (Array.isArray(line.product_id) ? line.product_id[0] : 0)).filter(Boolean))];
  const products = productIds.length
    ? await odooRead<RawProduct[]>("product.product", "read", [productIds, ["default_code"]])
    : [];
  const shop = await shopSignalsFor(numbers);
  const mapped = mapOrders({
    companyId,
    orders,
    lines,
    partners: partnerRows,
    pickings,
    invoices,
    products,
    shopByNumber: shop,
  });
  orderCache.liveOrders.set(companyId, { at: Date.now(), orders: mapped });
  return mapped;
}

export type LivePartner = { companyId: string; companyName: string; name: string };

export async function findOdooPartner(email: string): Promise<LivePartner | null> {
  type PartnerRow = {
    id: number;
    name?: string;
    commercial_partner_id?: [number, string] | false;
    customer_rank?: number;
    supplier_rank?: number;
  };
  let rows: PartnerRow[];
  try {
    rows = await odooRead<PartnerRow[]>("res.partner", "search_read", [[["email", "=ilike", email]]], {
      fields: ["name", "commercial_partner_id", "customer_rank", "supplier_rank"],
      limit: 5,
    });
  } catch {
    rows = await odooRead<PartnerRow[]>("res.partner", "search_read", [[["email", "=ilike", email]]], {
      fields: ["name", "commercial_partner_id"],
      limit: 5,
    });
  }
  const row = rows.find((partner) => (partner.customer_rank ?? 0) > 0 || (partner.supplier_rank ?? 0) === 0) ?? null;
  if (!row) return null;
  if ((row.supplier_rank ?? 0) > 0 && (row.customer_rank ?? 0) === 0) return null;
  const commercial = Array.isArray(row.commercial_partner_id) ? row.commercial_partner_id : null;
  return {
    companyId: `odoo:${commercial?.[0] ?? row.id}`,
    companyName: commercial?.[1] || row.name || "Customer",
    name: row.name || "Customer",
  };
}

export const liveSource = {
  mode: "live" as const,
  listOrders: readOrders,
  async getOrder(companyId: string, orderId: string): Promise<PortalOrder | null> {
    const orders = await readOrders(companyId);
    return orders.find((order) => order.id === orderId) ?? null;
  },
  async searchProducts(companyId: string, query: string): Promise<CatalogItem[]> {
    return catalogFrom(await readOrders(companyId), query);
  },
  async listJobs(companyId: string): Promise<JobOption[]> {
    const fromOrders = jobsFromOrders(await readOrders(companyId));
    const id = partnerId(companyId);
    if (!id) return fromOrders;
    try {
      const partners = await odooRead<
        Array<{ id: number; name?: string; street?: string | false; street2?: string | false; city?: string | false; supplier_rank?: number; customer_rank?: number }>
      >("res.partner", "search_read", [["|", ["id", "=", id], ["parent_id", "child_of", id]]], {
        fields: ["name", "street", "street2", "city", "supplier_rank", "customer_rank"],
        limit: 40,
      });
      const extra = partners
        .filter((partner) => !((partner.supplier_rank ?? 0) > 0 && (partner.customer_rank ?? 0) === 0))
        .map((partner) => {
          const address = [partner.street, partner.street2, partner.city].filter((part) => part && part !== "false").join(", ");
          return address ? { id: `odoo-job:${partner.id}`, label: partner.name || "Job", address } : null;
        })
        .filter((job): job is JobOption => Boolean(job));
      const seen = new Set(fromOrders.map((job) => job.address.toLowerCase()));
      return [...fromOrders, ...extra.filter((job) => !seen.has(job.address.toLowerCase()))];
    } catch {
      return fromOrders;
    }
  },
  async listCompanies(): Promise<CompanyOption[]> {
    return [];
  },
};
