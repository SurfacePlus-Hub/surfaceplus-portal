import { blankBody, readBody } from "@/lib/body";
import { normalizeEmail } from "@/lib/policy";
import { authLimited, consumeCode, json, noteAuth, rejectCrossSite, startSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = rejectCrossSite(request);
  if (denied) return denied;
  const body = await readBody(request).catch(() => blankBody());
  const email = normalizeEmail(body.email ?? "");
  const code = (body.code ?? "").trim();
  if (await authLimited(request, email, "verify")) {
    return json({ error: "Too many tries. Request a new code in a few minutes." }, 429);
  }
  const result = await consumeCode(email, code);
  if (!result.user) {
    await noteAuth(request, email, "verify");
    const error = result.locked
      ? "That code was used up. Request a new one."
      : "That code didn't match or it expired.";
    return json({ error }, 401);
  }
  await startSession(result.user.contactId, request);
  const home = result.user.role === "staff"
    ? "/admin"
    : result.user.companyId === "imkat" || result.user.companyId === "sample-builder-b"
      ? "/projects"
      : "/orders";
  return json({ ok: true, redirect: home });
}
