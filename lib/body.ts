export async function readBody(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const text = await request.text();
    if (text.length > 100_000) throw new Error("too_large");
    const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    const body: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") body[key] = String(value);
    }
    if (Array.isArray(parsed.lines)) body.lines = JSON.stringify(parsed.lines);
    return body;
  }
  const form = await request.formData();
  const body: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") body[key] = value;
  }
  return body;
}

export function blankBody(): Record<string, string> {
  return {};
}

export function isJson(request: Request): boolean {
  return (request.headers.get("content-type") || "").includes("application/json");
}
