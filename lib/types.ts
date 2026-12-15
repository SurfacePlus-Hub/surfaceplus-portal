export type StageId =
  | "quoting"
  | "quote_sent"
  | "ordered"
  | "at_warehouse"
  | "in_shop"
  | "delivery_scheduled"
  | "delivered";

export type FulfillmentMethod = "delivery" | "pickup";

export type InvoiceState = "due" | "paid" | "none";

export type PortalLine = {
  id: string;
  productId: string | null;
  sku: string | null;
  description: string;
  qty: number;
  unit: string;
  unitPriceCents: number;
};

export type PortalOrder = {
  id: string;
  number: string;
  companyId: string;
  jobName: string;
  jobAddress: string;
  stage: StageId;
  stageLabel: string;
  stageDetail: string;
  expectedLabel: string;
  deliveredLabel: string | null;
  method: FulfillmentMethod | null;
  invoice: InvoiceState;
  openBalanceCents: number;
  totalCents: number;
  totalCaption: string;
  photosHref: string | null;
  lines: PortalLine[];
  placedOnLabel: string | null;
};

export type CatalogItem = {
  id: string;
  sku: string | null;
  description: string;
  unit: string;
  lastQty: number;
  lastUnitPriceCents: number;
};

export type JobOption = {
  id: string;
  label: string;
  address: string;
};

export type CompanyOption = {
  id: string;
  name: string;
};

export type DraftLine = {
  productId: string | null;
  sku: string | null;
  description: string;
  qty: number;
  unit: string;
  lastUnitPriceCents: number | null;
};
