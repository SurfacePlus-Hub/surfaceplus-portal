export const JSON_BODY_LIMIT = 100_000;
export const UPLOAD_BODY_LIMIT = 10 * 1024 * 1024;

export class PayloadTooLarge extends Error {
  constructor() {
    super("too_large");
  }
}

export async function readLimitedBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const size = Number(declared);
    if (!Number.isFinite(size) || size < 0 || size > maxBytes) throw new PayloadTooLarge();
  }
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readLimitedJson(request: Request, maxBytes = JSON_BODY_LIMIT): Promise<unknown> {
  const bytes = await readLimitedBytes(request, maxBytes);
  if (bytes.byteLength === 0) return {};
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function readBody(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const parsed = (await readLimitedJson(request)) as Record<string, unknown>;
    const body: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") body[key] = String(value);
    }
    if (Array.isArray(parsed.lines)) body.lines = JSON.stringify(parsed.lines);
    return body;
  }
  const declared = request.headers.get("content-length");
  if (declared === null || Number(declared) > JSON_BODY_LIMIT) throw new PayloadTooLarge();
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
