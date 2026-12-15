const FORBIDDEN_KEY = /vendor|supplier|purchase_price|standard_price|margin|cost_price|seller_ids|brand_name|wholesale/i;

export function csrfDecision(
  headers: { site: string | null; origin: string | null },
  method: string,
): "allow" | "deny" {
  const verb = method.toUpperCase();
  if (verb === "GET" || verb === "HEAD" || verb === "OPTIONS") return "allow";
  if (headers.site === "same-origin" || headers.site === "none") return "allow";
  if (headers.site) return "deny";
  if (!headers.origin || headers.origin === "null") return "deny";
  return "allow";
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
}

export function assertCustomerSafe(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertCustomerSafe(entry, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_KEY.test(key)) {
      throw new Error(`unsafe field ${path}.${key}`);
    }
    assertCustomerSafe(entry, `${path}.${key}`);
  }
}

export function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Absolute portal origin from PORTAL_PUBLIC_URL only. Never from request headers. */
export function publicOrigin(): string | null {
  const candidate = process.env.PORTAL_PUBLIC_URL?.trim() ?? "";
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.username || url.password) return null;
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const deployed =
      (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" || process.env.NODE_ENV === "production";
    if (deployed) {
      if (url.protocol !== "https:") return null;
    } else if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function clampText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}
