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
  const user = await consumeCode(email, code);
  if (!user) {
    await noteAuth(request, email, "verify");
    return json({ error: "That code didn't match or it expired." }, 401);
  }
  await startSession(user.contactId, request);
  return json({ ok: true, redirect: user.role === "staff" ? "/admin" : "/orders" });
}
