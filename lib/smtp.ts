export type SmtpSettings = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user: string;
  pass: string;
};

/** Gmail on 465 is implicit TLS. 587 and any other port use STARTTLS. */
export function smtpSettings(): SmtpSettings | null {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = (process.env.SMTP_APP_PASSWORD ?? "").replace(/\s+/g, "");
  if (!user || !pass) return null;
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const parsed = Number(process.env.SMTP_PORT?.trim() || "465");
  const port = Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : 465;
  const secure = port === 465;
  return { host, port, secure, requireTLS: !secure, user, pass };
}
