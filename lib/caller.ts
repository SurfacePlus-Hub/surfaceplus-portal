/** Address of the caller, stable across the emails they try. Prefers the edge's real IP. */
export function callerAddress(headers: { get(name: string): string | null }): string {
  const real = headers.get("x-real-ip")?.trim() ?? "";
  if (real) return real.slice(0, 200);
  const hops = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return (hops[hops.length - 1] || "unknown").slice(0, 200);
}
