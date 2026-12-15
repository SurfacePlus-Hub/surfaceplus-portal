import { factDate, moneyToCents, toPacificIso } from "@/lib/format";
import { assertCustomerSafe } from "@/lib/safety";
import { describeStage, presentTiming, stageLabel } from "@/lib/stages";
import { orderNumberFromName, resolveStage, type OdooSignals, type ShopSignals } from "@/lib/signals";
import type { InvoiceState, PortalLine, PortalOrder } from "@/lib/types";

type Many = [number, string] | false | null;

export type RawOrder = {
  id: number;
  name: string;
  state?: string | false | null;
  date_order?: string | false | null;
  commitment_date?: string | false | null;
  client_order_ref?: string | false | null;
  partner_shipping_id?: Many;
  amount_total?: number | null;
};

export type RawLine = {
  id: number;
  order_id?: Many;
  name?: string | false | null;
  product_id?: Many;
  product_uom_qty?: number | null;
  product_uom?: Many;
  price_unit?: number | null;
  price_subtotal?: number | null;
  display_type?: string | false | null;
};

export type RawPartner = {
  id: number;
  name?: string | false | null;
  street?: string | false | null;
  street2?: string | false | null;
  city?: string | false | null;
};

export type RawPicking = {
  sale_id?: Many;
  origin?: string | false | null;
  state?: string | false | null;
  picking_type_code?: string | false | null;
  scheduled_date?: string | false | null;
  date_done?: string | false | null;
};

export type RawInvoice = {
  invoice_origin?: string | false | null;
  payment_state?: string | false | null;
  amount_residual?: number | null;
  state?: string | false | null;
  move_type?: string | false | null;
};

export type RawProduct = {
  id: number;
  default_code?: string | false | null;
};

function text(value: string | false | null | undefined): string {
  if (!value || value === "false") return "";
  return String(value).trim();
}

function manyId(value: Many | undefined): number | null {
  return Array.isArray(value) ? value[0] : null;
}

function manyName(value: Many | undefined): string {
  return Array.isArray(value) ? text(value[1]) : "";
}

function unitName(value: Many | undefined): string {
  const name = manyName(value).toLowerCase();
  if (!name || name === "units" || name === "unit" || name === "each") return "ea";
  if (name.includes("sq")) return "sq ft";
  if (name === "ft" || name === "lf" || name.includes("linear")) return "lf";
  return name.slice(0, 16);
}

function pickingSummary(pickings: RawPicking[]): Pick<OdooSignals, "incomingDone" | "incomingPartial" | "outgoingState" | "scheduledIso" | "deliveredIso"> {
  const incoming = pickings.filter((picking) => picking.picking_type_code === "incoming" && picking.state !== "cancel");
  const outgoing = pickings.filter((picking) => picking.picking_type_code === "outgoing" && picking.state !== "cancel");
  const incomingDoneCount = incoming.filter((picking) => picking.state === "done").length;
  const outgoingDone = outgoing.filter((picking) => picking.state === "done");
  let outgoingState: string | null = null;
  if (outgoing.length && outgoingDone.length === outgoing.length) outgoingState = "done";
  else if (outgoing.some((picking) => picking.state === "assigned" || picking.state === "done")) outgoingState = "assigned";
  else if (outgoing.some((picking) => picking.state === "confirmed")) outgoingState = "confirmed";
  else if (outgoing.length) outgoingState = "waiting";
  const scheduled = outgoing.find((picking) => picking.state !== "done" && text(picking.scheduled_date));
  const delivered = outgoingDone.map((picking) => text(picking.date_done)).filter(Boolean).sort().at(-1) ?? null;
  return {
    incomingDone: incoming.length > 0 && incomingDoneCount === incoming.length,
    incomingPartial: incomingDoneCount > 0 && incomingDoneCount < incoming.length,
    outgoingState,
    scheduledIso: toPacificIso(scheduled ? text(scheduled.scheduled_date) : null),
    deliveredIso: toPacificIso(delivered),
  };
}

function invoiceState(invoices: RawInvoice[], orderName: string): { invoice: InvoiceState; openBalanceCents: number } {
  const mine = invoices.filter((invoice) => {
    if (invoice.move_type && invoice.move_type !== "out_invoice") return false;
    if (invoice.state !== "posted") return false;
    return text(invoice.invoice_origin).toUpperCase().includes(orderName.toUpperCase());
  });
  if (!mine.length) return { invoice: "none", openBalanceCents: 0 };
  const open = mine.reduce((sum, invoice) => sum + moneyToCents(invoice.amount_residual ?? 0), 0);
  return { invoice: open > 0 ? "due" : "paid", openBalanceCents: Math.max(0, open) };
}

export function mapOrders(input: {
  companyId: string;
  orders: RawOrder[];
  lines: RawLine[];
  partners: RawPartner[];
  pickings: RawPicking[];
  invoices: RawInvoice[];
  products: RawProduct[];
  shopByNumber: Map<string, ShopSignals>;
  now?: Date;
}): PortalOrder[] {
  const partners = new Map(input.partners.map((partner) => [partner.id, partner]));
  const skus = new Map(input.products.map((product) => [product.id, text(product.default_code) || null]));
  const mapped = input.orders
    .filter((order) => order.state !== "cancel")
    .map((order) => {
      const number = orderNumberFromName(text(order.name) || `S${order.id}`);
      const lines = input.lines.filter((line) => manyId(line.order_id) === order.id && !text(line.display_type));
      const pickings = input.pickings.filter(
        (picking) => manyId(picking.sale_id) === order.id || text(picking.origin).toUpperCase().includes(number),
      );
      const summary = pickingSummary(pickings);
      const odoo: OdooSignals = {
        saleState: text(order.state) || null,
        commitmentIso: toPacificIso(text(order.commitment_date)),
        ...summary,
      };
      const resolved = resolveStage(odoo, input.shopByNumber.get(number) ?? null, input.now);
      const timing = presentTiming({
        stage: resolved.stage,
        expectedIso: resolved.expectedIso,
        deliveredIso: resolved.deliveredIso,
        now: input.now,
      });
      const shippingId = manyId(order.partner_shipping_id);
      const shipping = shippingId ? partners.get(shippingId) : undefined;
      const address = [text(shipping?.street), text(shipping?.street2), text(shipping?.city)].filter(Boolean).join(", ");
      const jobName = text(order.client_order_ref) || text(shipping?.name) || "Job";
      const portalLines: PortalLine[] = lines
        .filter((line) => (line.product_uom_qty ?? 0) > 0)
        .map((line) => {
          const productId = manyId(line.product_id);
          return {
            id: `line_${line.id}`,
            productId: productId ? `prod_${productId}` : null,
            sku: productId ? skus.get(productId) ?? null : null,
            description: text(line.name) || "Item",
            qty: Number(line.product_uom_qty ?? 0),
            unit: unitName(line.product_uom),
            unitPriceCents: moneyToCents(line.price_unit ?? 0),
          };
        });
      const quote = order.state === "draft" || order.state === "sent" || resolved.stage === "quoting" || resolved.stage === "quote_sent";
      const money = invoiceState(input.invoices, number);
      const portal: PortalOrder = {
        id: `so_${order.id}`,
        number,
        companyId: input.companyId,
        jobName,
        jobAddress: address,
        stage: resolved.stage,
        stageLabel: stageLabel(resolved.stage, resolved.method),
        stageDetail: describeStage({
          stage: resolved.stage,
          expectedLabel: timing.expectedLabel,
          method: resolved.method,
          note: resolved.note,
        }),
        expectedLabel: timing.expectedLabel,
        deliveredLabel: timing.deliveredLabel,
        method: resolved.method,
        invoice: money.invoice,
        openBalanceCents: money.openBalanceCents,
        totalCents: moneyToCents(order.amount_total ?? 0),
        totalCaption: quote ? "Quoted total" : "Order total",
        photosHref: resolved.photos ? `/photos/so_${order.id}` : null,
        lines: portalLines,
        placedOnLabel: factDate(toPacificIso(text(order.date_order))),
      };
      assertCustomerSafe(portal);
      return portal;
    });
  return mapped.sort((a, b) => Number(a.stage === "delivered") - Number(b.stage === "delivered"));
}
