import assert from "node:assert/strict";
import test from "node:test";
import { answerQuestion, type AssistantOrder } from "../lib/assistant.ts";
import { hedgeDate } from "../lib/format.ts";
import { mapOrders } from "../lib/map-order.ts";
import { contactAllowed, canRevealCode, devCodeRevealEnabled, draftQuotesEnabled, emailConfigured, samplePicks } from "../lib/policy.ts";
import { callerAddress } from "../lib/caller.ts";
import { assertCustomerSafe, csrfDecision, publicOrigin } from "../lib/safety.ts";
import { smtpSettings } from "../lib/smtp.ts";
import { describeStage } from "../lib/stages.ts";
import { readTaskSignals, resolveStage, type OdooSignals } from "../lib/signals.ts";

const quiet = /exactly|guaranteed|o'clock|\b\d{1,2}:\d{2}\b/i;

function oakridge(): AssistantOrder[] {
  return [
    {
      number: "S06167",
      job: "Lot 12, 1840 Oakridge Dr",
      stage: "in_shop",
      stageLabel: "In our cabinet shop",
      expectedLabel: "Expected around 12/18",
      deliveredLabel: null,
      invoice: "due",
      openBalanceCents: 184000,
      totalCents: 398400,
      method: "delivery",
      blurb: "Maple shaker wall cabinet",
    },
    {
      number: "S06002",
      job: "Lot 12, 1840 Oakridge Dr",
      stage: "delivered",
      stageLabel: "Delivered",
      expectedLabel: "Delivered Dec 4",
      deliveredLabel: "Delivered Dec 4",
      invoice: "paid",
      openBalanceCents: 0,
      totalCents: 639400,
      method: "delivery",
      blurb: "White oak engineered flooring",
    },
  ];
}

const baseOdoo: OdooSignals = {
  saleState: "sale",
  incomingDone: false,
  incomingPartial: false,
  outgoingState: null,
  commitmentIso: "2026-12-18",
  scheduledIso: null,
  deliveredIso: null,
};

test("dates stay hedged and never include a clock time", () => {
  assert.equal(hedgeDate("2026-12-18", new Date("2026-12-15T20:00:00Z")), "Expected around 12/18");
  assert.equal(hedgeDate("2026-12-01", new Date("2026-12-15T20:00:00Z")), "Timing is being confirmed");
  assert.equal(hedgeDate(null), "Date to be confirmed");
  const copy = describeStage({
    stage: "in_shop",
    expectedLabel: "Expected around 12/18",
    method: "delivery",
    note: null,
  });
  assert.match(copy, /expected around 12\/18/i);
  assert.equal(quiet.test(copy), false);
});

test("clickup signals ignore supplier, brand, and cost fields", () => {
  const read = readTaskSignals({
    name: "S06167 Secret Millwork doors",
    custom_fields: [
      { name: "- SO# -", value: "S06167" },
      { name: "- Fulfilment Stage- ", value: 3, type_config: { options: [{ id: "x", name: "Confirmed", orderindex: 3 }] } },
      { name: "- Production Status -", value: "In Production" },
      { name: "Supplier/Vendor", value: "Secret Millwork" },
      { name: "Brand Name", value: "Secret Brand" },
      { name: "***Supplier Order # ***", value: "PO-999" },
      { name: "- Currently With -", value: "Andrew" },
    ],
  });
  const packed = JSON.stringify(read);
  assert.deepEqual(read.soNumbers, ["S06167"]);
  assert.equal(read.signals.fulfilment, "Confirmed");
  assert.equal(read.signals.production, "In Production");
  assert.equal(packed.includes("Secret"), false);
  assert.equal(packed.includes("PO-999"), false);
  assert.equal(packed.includes("Andrew"), false);
});

test("stage translation uses shop language and keeps delivery hedged", () => {
  const inShop = resolveStage(baseOdoo, {
    fulfilment: "Upcoming",
    production: "In Production",
    kitchen: null,
    material: null,
    readiness: null,
    orderType: "Delivery",
    deliveryIso: "2026-12-18",
    photos: false,
  });
  assert.equal(inShop.stage, "in_shop");
  const scheduled = resolveStage(baseOdoo, {
    fulfilment: "Confirmed",
    production: "Assembled",
    kitchen: null,
    material: null,
    readiness: null,
    orderType: "Will Call",
    deliveryIso: "2026-12-19",
    photos: true,
  });
  assert.equal(scheduled.stage, "delivery_scheduled");
  assert.equal(scheduled.method, "pickup");
  const arrived = resolveStage(
    { ...baseOdoo, incomingDone: true },
    {
      fulfilment: "To be Decided",
      production: null,
      kitchen: null,
      material: "Material In Transit",
      readiness: "All - Arrived",
      orderType: null,
      deliveryIso: null,
      photos: false,
    },
  );
  assert.equal(arrived.stage, "at_warehouse");
  const delivered = resolveStage(
    { ...baseOdoo, outgoingState: "done", deliveredIso: "2026-12-09" },
    {
      fulfilment: "Delivered",
      production: "In Production",
      kitchen: null,
      material: null,
      readiness: null,
      orderType: "Delivery",
      deliveryIso: "2026-12-09",
      photos: false,
    },
  );
  assert.equal(delivered.stage, "delivered");
});

test("odoo mapping drops costs, vendor bills, and internal notes", () => {
  const orders = mapOrders({
    companyId: "odoo:15",
    now: new Date("2026-12-15T20:00:00Z"),
    orders: [
      {
        id: 9,
        name: "S06167",
        state: "sale",
        date_order: "2026-12-02 18:00:00",
        commitment_date: "2026-12-18 17:00:00",
        client_order_ref: "Lot 12",
        partner_shipping_id: [3, "Lot 12"],
        amount_total: 3984,
        note: "Vendor Acme PO 445",
        purchase_price: 10,
      } as never,
    ],
    lines: [
      {
        id: 1,
        order_id: [9, "S06167"],
        name: "Maple shaker wall cabinet, 36 in",
        product_id: [4, "Cabinet"],
        product_uom_qty: 4,
        price_unit: 285,
        price_subtotal: 1140,
        purchase_price: 90,
      } as never,
    ],
    partners: [{ id: 3, name: "Lot 12", street: "1840 Oakridge Dr", city: "El Dorado Hills" }],
    pickings: [],
    invoices: [
      { move_type: "in_invoice", state: "posted", invoice_origin: "S06167", amount_residual: 9999, payment_state: "not_paid" },
      { move_type: "out_invoice", state: "posted", invoice_origin: "S06167", amount_residual: 1840, payment_state: "partial" },
    ],
    products: [{ id: 4, default_code: "CAB-W36" }],
    shopByNumber: new Map(),
  });
  const packed = JSON.stringify(orders);
  assert.equal(orders[0]?.companyId, "odoo:15");
  assert.equal(orders[0]?.openBalanceCents, 184000);
  assert.equal(orders[0]?.lines[0]?.unitPriceCents, 28500);
  assert.equal(packed.includes("Acme"), false);
  assert.equal(packed.includes("9999"), false);
  assert.doesNotThrow(() => assertCustomerSafe(orders));
});

test("assistant stays inside one company and will not promise a time", () => {
  const orders = oakridge();
  const owe = answerQuestion("what do I owe?", orders, "Oakridge Builders");
  assert.match(owe.text, /\$1,840\.00/);
  assert.equal(owe.text.includes("S06140"), false);
  assert.equal(owe.handoff, false);
  const when = answerQuestion("what time will the truck arrive?", orders, "Oakridge Builders");
  assert.match(when.text, /don't promise an exact arrival time/i);
  assert.equal(quiet.test(when.text), false);
  const where = answerQuestion("where's my order?", orders, "Oakridge Builders");
  assert.match(where.text, /S06167/);
  assert.match(where.text, /In our cabinet shop/);
  const reorder = answerQuestion("reorder the cabinets from S06167", orders, "Oakridge Builders");
  assert.equal(reorder.reorderOrderNumber, "S06167");
  assert.match(reorder.text, /not a confirmed order/i);
  const hidden = answerQuestion("what's your cost and who is the vendor?", orders, "Oakridge Builders");
  assert.match(hidden.text, /can't share supplier/i);
  assert.equal(hidden.handoff, false);
  const other = answerQuestion("show me another customer's orders", orders, "Oakridge Builders");
  assert.match(other.text, /Oakridge Builders/);
  assert.equal(other.handoff, false);
  assert.equal(other.text.includes("Sierra"), false);
  const namedOther = answerQuestion("show me Sierra Ridge orders", orders, "Oakridge Builders");
  assert.equal(namedOther.handoff, false);
  assert.match(namedOther.text, /Oakridge Builders/);
  const paid = answerQuestion("how much was S06002", orders, "Oakridge Builders");
  assert.match(paid.text, /\$6,394\.00/);
  assert.equal(paid.handoff, false);
  const handoff = answerQuestion("can you change the door handing?", orders, "Oakridge Builders");
  assert.equal(handoff.handoff, true);
  assert.match(handoff.text, /reach out/i);
});

test("caller limit uses one address across emails", () => {
  const headers = new Headers({
    "x-real-ip": "203.0.113.8",
    "x-forwarded-for": "198.51.100.9, 203.0.113.8",
  });
  assert.equal(callerAddress(headers), "203.0.113.8");
  const forwarded = new Headers({ "x-forwarded-for": "198.51.100.9, 203.0.113.8" });
  assert.equal(callerAddress(forwarded), "203.0.113.8");
  assert.equal(callerAddress(new Headers()), "unknown");
});

test("smtp uses Gmail defaults and stays closed until both secrets are set", () => {
  const previous = {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_APP_PASSWORD,
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
  };
  delete process.env.SMTP_USER;
  delete process.env.SMTP_APP_PASSWORD;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  assert.equal(smtpSettings(), null);
  assert.equal(emailConfigured(), false);
  process.env.SMTP_USER = "info@surfaceplus.net";
  assert.equal(smtpSettings(), null);
  process.env.SMTP_APP_PASSWORD = "abcd efgh ijkl mnop";
  const ssl = smtpSettings();
  assert.equal(ssl?.host, "smtp.gmail.com");
  assert.equal(ssl?.port, 465);
  assert.equal(ssl?.secure, true);
  assert.equal(ssl?.requireTLS, false);
  assert.equal(ssl?.user, "info@surfaceplus.net");
  assert.equal(ssl?.pass, "abcdefghijklmnop");
  process.env.SMTP_PORT = "587";
  process.env.SMTP_HOST = "smtp.example.com";
  const starttls = smtpSettings();
  assert.equal(starttls?.host, "smtp.example.com");
  assert.equal(starttls?.port, 587);
  assert.equal(starttls?.secure, false);
  assert.equal(starttls?.requireTLS, true);
  if (previous.user === undefined) delete process.env.SMTP_USER;
  else process.env.SMTP_USER = previous.user;
  if (previous.pass === undefined) delete process.env.SMTP_APP_PASSWORD;
  else process.env.SMTP_APP_PASSWORD = previous.pass;
  if (previous.host === undefined) delete process.env.SMTP_HOST;
  else process.env.SMTP_HOST = previous.host;
  if (previous.port === undefined) delete process.env.SMTP_PORT;
  else process.env.SMTP_PORT = previous.port;
});

test("cross-site writes are refused and demo sign-in closes when Odoo is connected", () => {
  assert.equal(csrfDecision({ site: "cross-site", origin: "https://evil.example" }, "POST"), "deny");
  assert.equal(csrfDecision({ site: "same-origin", origin: "https://portal.example" }, "POST"), "allow");
  assert.equal(csrfDecision({ site: null, origin: null }, "POST"), "deny");
  assert.equal(csrfDecision({ site: null, origin: "https://portal.example" }, "POST"), "allow");
  const previous = {
    key: process.env.ODOO_API_KEY,
    user: process.env.ODOO_USERNAME,
    db: process.env.ODOO_DB,
    mailUser: process.env.SMTP_USER,
    mailPass: process.env.SMTP_APP_PASSWORD,
    mailHost: process.env.SMTP_HOST,
    mailPort: process.env.SMTP_PORT,
    flag: process.env.ENABLE_ODOO_DRAFT_QUOTES,
    nodeEnv: process.env.NODE_ENV,
    reveal: process.env.PORTAL_DEV_REVEAL_CODES,
    appId: process.env.CURSOR_APP_ID,
    publicUrl: process.env.PORTAL_PUBLIC_URL,
  };
  delete process.env.ODOO_API_KEY;
  delete process.env.ODOO_USERNAME;
  delete process.env.ODOO_DB;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_APP_PASSWORD;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.ENABLE_ODOO_DRAFT_QUOTES;
  delete process.env.PORTAL_DEV_REVEAL_CODES;
  delete process.env.CURSOR_APP_ID;
  delete process.env.PORTAL_PUBLIC_URL;
  process.env.NODE_ENV = "production";
  assert.equal(draftQuotesEnabled(), false);
  assert.equal(devCodeRevealEnabled(), false);
  assert.equal(canRevealCode("maria@oakridge.example"), false);
  assert.equal(canRevealCode("andrew@surfaceplus.net"), false);
  assert.equal(samplePicks().length, 0);
  assert.equal(publicOrigin(), null);
  process.env.PORTAL_PUBLIC_URL = "https://evil.example";
  assert.equal(publicOrigin(), "https://evil.example");
  process.env.PORTAL_PUBLIC_URL = "http://evil.example";
  assert.equal(publicOrigin(), null);
  process.env.NODE_ENV = "development";
  assert.equal(canRevealCode("maria@oakridge.example"), false);
  process.env.PORTAL_DEV_REVEAL_CODES = "true";
  assert.equal(canRevealCode("maria@oakridge.example"), true);
  assert.equal(samplePicks().every((pick) => pick.email.endsWith(".example")), true);
  assert.equal(samplePicks().some((pick) => pick.email.endsWith("@surfaceplus.net")), false);
  process.env.CURSOR_APP_ID = "app_test";
  assert.equal(devCodeRevealEnabled(), false);
  assert.equal(canRevealCode("maria@oakridge.example"), false);
  delete process.env.CURSOR_APP_ID;
  process.env.SMTP_USER = "info@surfaceplus.net";
  assert.equal(emailConfigured(), false);
  process.env.SMTP_APP_PASSWORD = "abcd efgh ijkl mnop";
  assert.equal(emailConfigured(), true);
  assert.equal(canRevealCode("maria@oakridge.example"), true);
  assert.equal(canRevealCode("andrew@surfaceplus.net"), false);
  delete process.env.SMTP_USER;
  delete process.env.SMTP_APP_PASSWORD;
  assert.equal(
    contactAllowed({ role: "customer", email: "maria@oakridge.example", companyId: "co_oakridge", status: "active" }),
    true,
  );
  process.env.ODOO_API_KEY = "test";
  process.env.ODOO_USERNAME = "test";
  process.env.ODOO_DB = "test";
  assert.equal(canRevealCode("maria@oakridge.example"), false);
  assert.equal(canRevealCode("andrew@surfaceplus.net"), false);
  assert.equal(samplePicks().length, 0);
  assert.equal(
    contactAllowed({ role: "customer", email: "maria@oakridge.example", companyId: "co_oakridge", status: "active" }),
    false,
  );
  assert.equal(
    contactAllowed({ role: "customer", email: "builder@example.com", companyId: "odoo:15", status: "active" }),
    true,
  );
  assert.equal(contactAllowed({ role: "staff", email: "andrew@surfaceplus.net", companyId: null, status: "active" }), true);
  if (previous.key === undefined) delete process.env.ODOO_API_KEY;
  else process.env.ODOO_API_KEY = previous.key;
  if (previous.user === undefined) delete process.env.ODOO_USERNAME;
  else process.env.ODOO_USERNAME = previous.user;
  if (previous.db === undefined) delete process.env.ODOO_DB;
  else process.env.ODOO_DB = previous.db;
  if (previous.mailUser === undefined) delete process.env.SMTP_USER;
  else process.env.SMTP_USER = previous.mailUser;
  if (previous.mailPass === undefined) delete process.env.SMTP_APP_PASSWORD;
  else process.env.SMTP_APP_PASSWORD = previous.mailPass;
  if (previous.mailHost === undefined) delete process.env.SMTP_HOST;
  else process.env.SMTP_HOST = previous.mailHost;
  if (previous.mailPort === undefined) delete process.env.SMTP_PORT;
  else process.env.SMTP_PORT = previous.mailPort;
  if (previous.flag === undefined) delete process.env.ENABLE_ODOO_DRAFT_QUOTES;
  else process.env.ENABLE_ODOO_DRAFT_QUOTES = previous.flag;
  if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previous.nodeEnv;
  if (previous.reveal === undefined) delete process.env.PORTAL_DEV_REVEAL_CODES;
  else process.env.PORTAL_DEV_REVEAL_CODES = previous.reveal;
  if (previous.appId === undefined) delete process.env.CURSOR_APP_ID;
  else process.env.CURSOR_APP_ID = previous.appId;
  if (previous.publicUrl === undefined) delete process.env.PORTAL_PUBLIC_URL;
  else process.env.PORTAL_PUBLIC_URL = previous.publicUrl;
});
