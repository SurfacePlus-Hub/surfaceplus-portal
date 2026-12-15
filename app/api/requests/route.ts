import { seeOther } from "@/lib/redirect";
import { isJson, readBody } from "@/lib/body";
import { sql } from "@/lib/db";
import { requestMessage, sendEmail } from "@/lib/email";
import { pacificToday } from "@/lib/format";
import { emailConfigured, isDemoEmail, STAFF_NOTIFY_EMAIL } from "@/lib/policy";
import { clampText } from "@/lib/safety";
import { authLimited, json, noteAuth, requireCompany } from "@/lib/session";
import { getSource } from "@/lib/source";
import { createRequest, priceLines } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await requireCompany(request);
  if (context instanceof Response) return context;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "Check the request and try again." }, 400);
  const jobLabel = clampText(body.jobLabel, 240);
  const notes = clampText(body.notes, 2000);
  const method = body.method === "pickup" ? "pickup" : body.method === "delivery" ? "delivery" : "";
  const requestedDate = (body.requestedDate ?? "").trim();
  if (!jobLabel || !method) return json({ error: "Add a job address and choose delivery or pickup." }, 400);
  if (requestedDate && !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
    return json({ error: "Use a real date, or leave it blank and we'll confirm one." }, 400);
  }
  if (requestedDate && requestedDate < pacificToday()) {
    return json({ error: "Pick today or a later date. We'll still confirm it." }, 400);
  }
  let incoming: { productId?: string; qty: number }[] = [];
  try {
    const parsed = JSON.parse(body.lines || "[]") as { productId?: string; qty?: number }[];
    if (!Array.isArray(parsed)) throw new Error("bad");
    incoming = parsed.map((line) => ({ productId: line.productId, qty: Number(line.qty) }));
  } catch {
    return json({ error: "Add at least one material." }, 400);
  }
  const catalog = await getSource().searchProducts(context.companyId!, "");
  const lines = priceLines(catalog, incoming);
  if (!lines) return json({ error: "Use materials this company has ordered before, with a quantity above zero." }, 400);
  if (await authLimited(request, context.user.contactId, "reorder")) {
    return json({ error: "Too many requests. Wait a few minutes and try again." }, 429);
  }
  await noteAuth(request, context.user.contactId, "reorder");
  const recent = await sql<{ count: string }>(
    `select count(*)::text as count from order_requests
     where contact_id = $1 and notification_status = 'sent' and created_at > now() - interval '15 minutes'`,
    [context.user.contactId],
  );
  const suppressMail = Number(recent[0]?.count ?? 0) > 0;
  const id = await createRequest({
    companyId: context.companyId!,
    companyName: context.companyName || "Customer",
    contactId: context.user.contactId,
    contactName: context.user.name,
    contactEmail: context.user.email,
    jobLabel,
    requestedDate: requestedDate || null,
    method,
    notes,
    sourceOrderNumber: clampText(body.sourceLabel, 40) || null,
    lines,
    notificationStatus: suppressMail ? "deduped" : "pending",
  });
  let notification: "sent" | "skipped" | "failed" | "deduped" = suppressMail ? "deduped" : "skipped";
  if (!suppressMail && emailConfigured()) {
    const message = requestMessage({
      company: context.companyName || "Customer",
      contact: context.user.name,
      email: context.user.email,
      job: jobLabel,
      when: requestedDate,
      method,
      notes,
      lines,
    });
    notification = await sendEmail({ to: STAFF_NOTIFY_EMAIL, ...message });
    if (!isDemoEmail(context.user.email)) {
      await sendEmail({
        to: context.user.email,
        subject: "We received your Surface Plus request",
        text: "We received your request. This is not a confirmed order. Surface Plus will confirm pricing and the date.",
        html: "<p>We received your request. This is not a confirmed order. Surface Plus will confirm pricing and the date.</p>",
      });
    }
  }
  await sql("update order_requests set notification_status = $2 where id = $1", [id, notification]);
  if (!isJson(request)) {
    return seeOther(`/reorder/sent?id=${encodeURIComponent(id)}`);
  }
  return json({ id });
}
