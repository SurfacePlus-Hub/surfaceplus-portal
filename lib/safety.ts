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

export function publicOrigin(request: Request): string | null {
  const fromEnv = process.env.PORTAL_PUBLIC_URL?.trim();
  const candidate = fromEnv || request.headers.get("origin");
  if (!candidate || candidate === "null") return null;
  try {
    const url = new URL(candidate);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "https:" || (url.protocol === "http:" && local)) return url.origin;
  } catch {
    return null;
  }
  return null;
}

export function clampText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}
