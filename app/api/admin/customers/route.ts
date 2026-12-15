import { seeOther } from "@/lib/redirect";
import { blankBody, readBody } from "@/lib/body";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { randomToken } from "@/lib/hash";
import { findOdooPartner } from "@/lib/live-source";
import { emailConfigured, normalizeEmail, odooConfigured } from "@/lib/policy";
import { clampText, escapeHtml, publicOrigin } from "@/lib/safety";
import { companyIsKnown, json, requireStaff } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await readBody(request).catch(() => blankBody());
  const name = clampText(body.name, 80);
  const email = normalizeEmail(body.email ?? "");
  if (!name || !email.includes("@")) {
    return json({ error: "Enter a name and the email on the account." }, 400);
  }
  let companyId = body.companyId ?? "";
  let companyName = "";
  if (odooConfigured()) {
    try {
      const partner = await findOdooPartner(email);
      if (!partner) return json({ error: "That email isn't on a Surface Plus customer in Odoo." }, 404);
      companyId = partner.companyId;
      companyName = partner.companyName;
    } catch {
      return json({ error: "Odoo didn't answer. Try the invite again in a minute." }, 502);
    }
  } else {
    if (!(await companyIsKnown(companyId))) return json({ error: "Choose one of the sample companies." }, 400);
    const companies = await sql<{ name: string }>("select name from companies where id = $1", [companyId]);
    companyName = companies[0]?.name ?? "Customer";
  }
  try {
    await sql(
      `insert into contacts (id, company_id, company_name, name, email, role, status)
       values ($1, $2, $3, $4, $5, 'customer', 'active')`,
      [`ct_${randomToken().slice(0, 12)}`, companyId, companyName, name, email],
    );
  } catch {
    return json({ error: "That email is already on the portal." }, 409);
  }
  if (emailConfigured()) {
    const origin = publicOrigin(request);
    const where = origin ? `Sign in at ${origin} with this email.` : "Ask Surface Plus for the portal link, then sign in with this email.";
    await sendEmail({
      to: email,
      subject: "You're invited to the Surface Plus builder portal",
      text: `Hello ${name}, you're invited to the Surface Plus builder portal for ${companyName}. ${where} We'll email a one-time code. No password.`,
      html: `<p>Hello ${escapeHtml(name)}, you're invited to the Surface Plus builder portal for ${escapeHtml(companyName)}.</p><p>${escapeHtml(where)} We'll email a one-time code. No password.</p>`,
    });
  }
  return seeOther("/admin/customers");
}
