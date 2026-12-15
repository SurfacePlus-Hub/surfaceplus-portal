const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}$${dollars.toLocaleString("en-US")}.${String(rem).padStart(2, "0")}`;
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  const rounded = Math.round(qty * 100) / 100;
  return String(rounded);
}

export function pacificToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function hedgeDate(iso: string | null | undefined, now = new Date()): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Date to be confirmed";
  if (iso < pacificToday(now)) return "Timing is being confirmed";
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return `Expected around ${month}/${day}`;
}

export function factDate(iso: string | null | undefined): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${MONTHS[month - 1]} ${day}`;
}

/** Odoo datetimes are UTC. ClickUp dates are unix milliseconds. Both become a Pacific calendar day. */
export function toPacificIso(value: unknown): string | null {
  if (value == null || value === false || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[ T]/.test(value)) {
    const stamp = value.includes("T") ? value : value.replace(" ", "T");
    const withZone = /z$|[+-]\d{2}:?\d{2}$/i.test(stamp) ? stamp : `${stamp}Z`;
    const date = new Date(withZone);
    if (Number.isNaN(date.getTime())) return null;
    return pacificToday(date);
  }
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 1_000_000_000) return null;
  const ms = numeric < 10_000_000_000 ? numeric * 1000 : numeric;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return pacificToday(date);
}

export function moneyToCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}
