export const STAFF_NOTIFY_EMAIL = "andrew@surfaceplus.net";
export const PAY_URL = "https://www.surfaceplus.net/pay";
export const PHONE_DISPLAY = "(916) 566-9090";
export const PHONE_TEL = "+19165669090";
export const SHOP_ADDRESS = "4640 Dry Creek Rd, Sacramento";
export const GUIDING_LINE = "Work with purpose. Serve with care.";

export function odooConfigured(): boolean {
  return Boolean(
    process.env.ODOO_API_KEY?.trim() &&
      process.env.ODOO_USERNAME?.trim() &&
      process.env.ODOO_DB?.trim(),
  );
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function draftQuotesEnabled(): boolean {
  return process.env.ENABLE_ODOO_DRAFT_QUOTES === "true";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isDemoEmail(email: string): boolean {
  return normalizeEmail(email).endsWith(".example");
}

/** On-screen codes exist only while live customer data is not connected. */
export function canRevealCode(email: string): boolean {
  if (odooConfigured()) return false;
  if (!emailConfigured()) return true;
  return isDemoEmail(email);
}

export type SamplePick = { email: string; label: string; detail: string };

const CUSTOMER_PICKS: SamplePick[] = [
  { email: "maria@oakridge.example", label: "Maria Chen", detail: "Oakridge Builders" },
  { email: "dan@sierraridge.example", label: "Dan Okonkwo", detail: "Sierra Ridge Homes" },
  { email: "alex@capitalcity.example", label: "Alex Nguyen", detail: "Capital City Remodel" },
];

export function samplePicks(): SamplePick[] {
  if (odooConfigured()) return [];
  const picks = [...CUSTOMER_PICKS];
  if (!emailConfigured()) {
    picks.push({
      email: STAFF_NOTIFY_EMAIL,
      label: "Surface Plus staff",
      detail: "Review the request queue",
    });
  }
  return picks;
}

export type AccessContact = {
  role: string;
  email: string;
  companyId: string | null;
  status: string;
};

export function contactAllowed(contact: AccessContact): boolean {
  if (contact.status !== "active") return false;
  if (contact.role === "staff") return true;
  if (contact.role !== "customer" || !contact.companyId) return false;
  if (odooConfigured()) {
    if (isDemoEmail(contact.email)) return false;
    if (!contact.companyId.startsWith("odoo:")) return false;
  }
  return true;
}
