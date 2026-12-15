import { readBody } from "@/lib/body";
import { signInMessage, sendEmail } from "@/lib/email";
import { canRevealCode, emailConfigured, normalizeEmail } from "@/lib/policy";
import { publicOrigin } from "@/lib/safety";
import { authLimited, issueLogin, json, lookupContact, noteAuth, rejectCrossSite } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = rejectCrossSite(request);
  if (denied) return denied;
  let body: Record<string, string>;
  try {
    body = await readBody(request);
  } catch {
    return json({ error: "Enter the email we have on file." }, 400);
  }
  const email = normalizeEmail(body.email ?? "");
  if (!email.includes("@") || email.length > 200) return json({ error: "Enter the email we have on file." }, 400);
  if (await authLimited(request, email, "request")) {
    return json({ error: "Too many codes. Wait a few minutes and try again." }, 429);
  }
  await noteAuth(request, email, "request");
  const reveal = canRevealCode(email);
  if (!emailConfigured() && !reveal) {
    return json({ error: "Sign-in is not yet configured." }, 503);
  }
  const found = await lookupContact(email);
  const payload: { ok: true; delivery: "sample" | "email"; code?: string } = {
    ok: true,
    delivery: reveal ? "sample" : "email",
  };
  if (!found.user) return json(payload);
  const issued = await issueLogin(found.user.contactId);
  const origin = publicOrigin();
  const link = origin ? `${origin}/login/confirm?token=${encodeURIComponent(issued.token)}` : null;
  if (emailConfigured()) {
    const message = signInMessage({ code: issued.code, link });
    await sendEmail({ to: email, subject: "Your Surface Plus sign-in code", ...message });
  }
  if (reveal) payload.code = issued.code;
  return json(payload);
}
