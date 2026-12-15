import "server-only";
import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/safety";
import { smtpSettings } from "@/lib/smtp";

export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<"sent" | "skipped" | "failed"> {
  const smtp = smtpSettings();
  if (!smtp) return "skipped";
  const from = process.env.PORTAL_EMAIL_FROM?.trim() || `Surface Plus <${smtp.user}>`;
  try {
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      requireTLS: smtp.requireTLS,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
    });
    await transport.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return "sent";
  } catch {
    return "failed";
  }
}

export function signInMessage(input: { code: string; link: string | null }): { text: string; html: string } {
  const linkLine = input.link ? `Or open this link and confirm: ${input.link}` : "Return to the portal and enter the code.";
  const text = `Your Surface Plus sign-in code is ${input.code}. It expires in 15 minutes. ${linkLine} If you did not ask for this, you can ignore it.`;
  const html = `<p>Your Surface Plus sign-in code is <strong>${escapeHtml(input.code)}</strong>.</p><p>It expires in 15 minutes.</p>${
    input.link ? `<p><a href="${escapeHtml(input.link)}">Confirm sign-in</a></p>` : ""
  }<p>If you did not ask for this, you can ignore it.</p>`;
  return { text, html };
}

export function requestMessage(input: {
  company: string;
  contact: string;
  email: string;
  job: string;
  when: string;
  method: string;
  notes: string;
  lines: { description: string; qty: number; unit: string }[];
}): { subject: string; text: string; html: string } {
  const subject = `Portal reorder request from ${input.company}`;
  const lineText = input.lines.map((line) => `- ${line.qty} ${line.unit} ${line.description}`).join("\n");
  const text = [
    `${input.contact} (${input.email}) sent a reorder request.`,
    "This is not a confirmed order. Confirm pricing and the date before you send a quote.",
    `Job: ${input.job}`,
    `Requested date: ${input.when || "not set"}`,
    `Method: ${input.method}`,
    `Notes: ${input.notes || "none"}`,
    lineText,
  ].join("\n");
  const rows = input.lines
    .map(
      (line) =>
        `<li>${escapeHtml(String(line.qty))} ${escapeHtml(line.unit)} — ${escapeHtml(line.description)}</li>`,
    )
    .join("");
  const html = `<p><strong>${escapeHtml(input.contact)}</strong> (${escapeHtml(input.email)}) sent a reorder request for ${escapeHtml(input.company)}.</p><p>This is not a confirmed order. Confirm pricing and the date before you send a quote.</p><p>Job: ${escapeHtml(input.job)}<br>Requested date: ${escapeHtml(input.when || "not set")}<br>Method: ${escapeHtml(input.method)}</p><p>Notes: ${escapeHtml(input.notes || "none")}</p><ul>${rows}</ul>`;
  return { subject, text, html };
}
