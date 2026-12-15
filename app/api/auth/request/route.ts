import { after } from "next/server";
import { readBody } from "@/lib/body";
import { signInMessage, sendEmail } from "@/lib/email";
import { sha256 } from "@/lib/hash";
import { canRevealCode, emailConfigured, normalizeEmail } from "@/lib/policy";
import { publicOrigin } from "@/lib/safety";
import { sql } from "@/lib/db";
import { authLimited, issueLogin, json, lookupContact, noteAuth, rejectCrossSite } from "@/lib/session";

export const runtime = "nodejs";

const SIGN_IN_FLOOR_MS = 700;

async function padSignIn(started: number): Promise<void> {
  const wait = SIGN_IN_FLOOR_MS - (Date.now() - started);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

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
  const started = Date.now();
  const found = await lookupContact(email);
  const payload: { ok: true; delivery: "sample" | "email"; code?: string } = {
    ok: true,
    delivery: reveal ? "sample" : "email",
  };
  if (!found.user) {
    sha256(email);
    await sql("select id from contacts where email = $1", ["none@invalid.example"]);
    await padSignIn(started);
    return json(payload);
  }
  const issued = await issueLogin(found.user.contactId);
  const origin = publicOrigin();
  if (issued && emailConfigured()) {
    const link = origin ? `${origin}/login/confirm?token=${encodeURIComponent(issued.token)}` : null;
    const message = signInMessage({ code: issued.code, link });
    const mail = { to: email, subject: "Your Surface Plus sign-in code", ...message };
    after(() => sendEmail(mail));
  }
  if (reveal && issued) payload.code = issued.code;
  await padSignIn(started);
  return json(payload);
}
