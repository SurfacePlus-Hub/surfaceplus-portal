import { toPacificIso } from "@/lib/format";
import type { FulfillmentMethod, StageId } from "@/lib/types";

export type ShopSignals = {
  fulfilment: string | null;
  production: string | null;
  kitchen: string | null;
  material: string | null;
  readiness: string | null;
  orderType: string | null;
  deliveryIso: string | null;
  photos: boolean;
};

export type OdooSignals = {
  saleState: string | null;
  incomingDone: boolean;
  incomingPartial: boolean;
  outgoingState: string | null;
  commitmentIso: string | null;
  scheduledIso: string | null;
  deliveredIso: string | null;
};

export type ResolvedStage = {
  stage: StageId;
  method: FulfillmentMethod | null;
  expectedIso: string | null;
  deliveredIso: string | null;
  photos: boolean;
  note: string | null;
};

type FieldOption = { id?: string; name?: string; label?: string; orderindex?: number };
type CustomField = {
  name?: string;
  value?: unknown;
  type?: string;
  type_config?: { options?: FieldOption[] };
};

const EMPTY_SHOP: ShopSignals = {
  fulfilment: null,
  production: null,
  kitchen: null,
  material: null,
  readiness: null,
  orderType: null,
  deliveryIso: null,
  photos: false,
};

function norm(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

function fieldKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z#]/g, "");
}

function optionLabel(field: CustomField): string | null {
  const options = field.type_config?.options ?? [];
  const value = field.value;
  if (value == null || value === false || value === "") return null;
  const match = options.find(
    (option) =>
      option.id === value ||
      option.orderindex === value ||
      String(option.orderindex) === String(value) ||
      option.name === value ||
      option.label === value,
  );
  const label = (match?.name || match?.label || "").trim();
  if (label) return label;
  if (typeof value === "string") {
    const text = value.trim();
    return text || null;
  }
  if (typeof value === "boolean") return value ? "true" : null;
  return null;
}

function soNumbersIn(value: unknown): string[] {
  const found = String(value ?? "").toUpperCase().match(/S\d{4,6}/g) ?? [];
  return [...new Set(found)];
}

export function readTaskSignals(task: {
  name?: string;
  custom_fields?: CustomField[];
}): { soNumbers: string[]; signals: ShopSignals } {
  const signals: ShopSignals = { ...EMPTY_SHOP };
  const numbers = new Set<string>(soNumbersIn(task.name));
  for (const field of task.custom_fields ?? []) {
    const key = fieldKey(field.name ?? "");
    if (key === "so#") {
      soNumbersIn(field.value).forEach((number) => numbers.add(number));
      continue;
    }
    if (key === "fulfilmentstage" || key === "fulfillmentstage") signals.fulfilment = optionLabel(field);
    else if (key === "productionstatus") signals.production = optionLabel(field);
    else if (key === "kitchenstage") signals.kitchen = optionLabel(field);
    else if (key === "materialstatus") signals.material = optionLabel(field);
    else if (key === "materialreadiness") signals.readiness = optionLabel(field);
    else if (key === "ordertype") signals.orderType = optionLabel(field);
    else if (key === "deliverydate") signals.deliveryIso = toPacificIso(field.value);
    else if (key === "photos") signals.photos = field.value === true || field.value === "true";
  }
  return { soNumbers: [...numbers], signals };
}

function fulfilmentRank(value: string | null): number {
  const text = norm(value);
  if (!text) return -1;
  if (/partial/.test(text)) return 50;
  if (/delivered|picked up|complete/.test(text)) return 60;
  if (/on delivery/.test(text)) return 40;
  if (/confirmed/.test(text)) return 30;
  if (/upcoming/.test(text)) return 20;
  if (/will call/.test(text)) return 15;
  return 0;
}

function productionRank(value: string | null): number {
  const text = norm(value);
  if (!text || /project closed/.test(text)) return /project closed/.test(text) ? 6 : -1;
  if (/staged/.test(text)) return 5;
  if (/assembl/.test(text)) return 4;
  if (/in production|on hold|incomplete/.test(text)) return 3;
  if (/scheduled/.test(text)) return 2;
  if (/awaiting/.test(text)) return 1;
  return 0;
}

function arrived(shop: ShopSignals | null, odoo: OdooSignals): boolean {
  const text = norm(`${shop?.material ?? ""} ${shop?.readiness ?? ""}`);
  return /arriv|received|inspected/.test(text) || odoo.incomingDone || odoo.incomingPartial;
}

function shopWork(shop: ShopSignals | null): boolean {
  const text = norm(shop?.production);
  if (!text || /project closed/.test(text)) return false;
  return productionRank(shop?.production ?? null) >= 1;
}

function methodFrom(shop: ShopSignals | null): FulfillmentMethod | null {
  const text = norm(`${shop?.orderType ?? ""} ${shop?.fulfilment ?? ""}`);
  if (/will call|picked up/.test(text)) return "pickup";
  if (/delivery/.test(text)) return "delivery";
  return null;
}

function noteFor(shop: ShopSignals | null, odoo: OdooSignals): string | null {
  const fulfilment = norm(shop?.fulfilment);
  const production = norm(shop?.production);
  if (/partial/.test(fulfilment)) {
    return "Part of this order has already gone out. The rest is still being scheduled.";
  }
  if (/on hold|incomplete/.test(production)) {
    return "The shop has this order, and the schedule is being confirmed.";
  }
  if (odoo.incomingPartial && !/all/.test(norm(shop?.readiness))) {
    return "Some of this material is at our warehouse. The rest is still on the way.";
  }
  return null;
}

export function resolveStage(odoo: OdooSignals, shop: ShopSignals | null, now = new Date()): ResolvedStage {
  const rank = fulfilmentRank(shop?.fulfilment ?? null);
  const quoteAccepted = odoo.saleState === "sale" || odoo.saleState === "done";
  const fullyOut = rank >= 60 || odoo.outgoingState === "done";
  const kitchen = norm(shop?.kitchen);
  let stage: StageId;
  if (fullyOut) stage = "delivered";
  else if (shopWork(shop) && rank < 30) stage = "in_shop";
  else if (rank >= 30 || odoo.outgoingState === "assigned" || odoo.outgoingState === "confirmed") {
    stage = "delivery_scheduled";
  } else if (arrived(shop, odoo)) stage = "at_warehouse";
  else if (!quoteAccepted && (/quote sent|revision/.test(kitchen) || odoo.saleState === "sent")) stage = "quote_sent";
  else if (!quoteAccepted && (/inquiry|design|quoting/.test(kitchen) || odoo.saleState === "draft")) stage = "quoting";
  else if (!quoteAccepted && !odoo.saleState && !kitchen && rank < 0 && !shopWork(shop) && !arrived(shop, odoo)) {
    stage = "quoting";
  } else stage = "ordered";

  const expectedIso = shop?.deliveryIso || odoo.scheduledIso || odoo.commitmentIso;
  return {
    stage,
    method: methodFrom(shop),
    expectedIso: stage === "delivered" ? null : expectedIso,
    deliveredIso: stage === "delivered" ? odoo.deliveredIso || shop?.deliveryIso || null : null,
    photos: Boolean(shop?.photos),
    note: noteFor(shop, odoo),
  };
}

export function mergeShop(left: ShopSignals, right: ShopSignals): ShopSignals {
  return {
    fulfilment: fulfilmentRank(right.fulfilment) > fulfilmentRank(left.fulfilment) ? right.fulfilment : left.fulfilment,
    production: productionRank(right.production) > productionRank(left.production) ? right.production : left.production,
    kitchen: right.kitchen || left.kitchen,
    material: right.material || left.material,
    readiness: right.readiness || left.readiness,
    orderType: right.orderType || left.orderType,
    deliveryIso: right.deliveryIso || left.deliveryIso,
    photos: left.photos || right.photos,
  };
}

export function orderNumberFromName(name: string): string {
  const match = name.toUpperCase().match(/S\d{4,6}/);
  return match ? match[0] : name.trim();
}
