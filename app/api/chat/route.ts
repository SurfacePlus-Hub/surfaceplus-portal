import { readBody } from "@/lib/body";
import { answerQuestion, type AssistantOrder } from "@/lib/assistant";
import { sendEmail } from "@/lib/email";
import { emailConfigured, STAFF_NOTIFY_EMAIL } from "@/lib/policy";
import { clampText } from "@/lib/safety";
import { authLimited, getPortalContext, json, noteAuth, rejectCrossSite } from "@/lib/session";
import { getSource } from "@/lib/source";
import { createHandoff, handoffNotice, rememberChat, saveDraft, tooManyChats } from "@/lib/store";
import type { PortalOrder } from "@/lib/types";

export const runtime = "nodejs";

function toAssistant(order: PortalOrder): AssistantOrder {
  return {
    number: order.number,
    job: [order.jobName, order.jobAddress].filter(Boolean).join(", "),
    stage: order.stage,
    stageLabel: order.stageLabel,
    expectedLabel: order.expectedLabel,
    deliveredLabel: order.deliveredLabel,
    invoice: order.invoice,
    openBalanceCents: order.openBalanceCents,
    totalCents: order.totalCents,
    method: order.method,
    blurb: order.lines.map((line) => line.description).join(", ").slice(0, 240),
  };
}

export async function POST(request: Request) {
  const denied = rejectCrossSite(request);
  if (denied) return denied;
  const context = await getPortalContext();
  if (!context?.companyId) return json({ error: "Sign in required." }, 401);
  const body = await readBody(request).catch(() => null);
  const message = clampText(body?.message, 1000);
  if (!message) return json({ error: "Ask a question about your orders." }, 400);
  if (!context.preview && (await tooManyChats(context.user.contactId))) {
    return json({ reply: "Let's pause there. Call (916) 566-9090 if you need someone now." });
  }
  let orders: PortalOrder[] = [];
  try {
    orders = await getSource().listOrders(context.companyId);
  } catch {
    return json({ reply: "I couldn't read orders just now. Call (916) 566-9090 and we'll look it up." });
  }
  const result = answerQuestion(message, orders.map(toAssistant), context.companyName || "your company");
  if (context.preview && (result.handoff || result.reorderOrderNumber)) {
    return json({
      reply: "In preview I can answer from this customer's orders, but I won't start a reorder or a handoff.",
    });
  }
  let href: string | undefined;
  if (result.reorderOrderNumber) {
    const order = orders.find((item) => item.number.toUpperCase() === result.reorderOrderNumber);
    if (order) {
      const id = await saveDraft({
        companyId: context.companyId,
        contactId: context.user.contactId,
        sourceLabel: order.number,
        lines: order.lines.map((line) => ({
          productId: line.productId,
          sku: line.sku,
          description: line.description,
          qty: line.qty,
          unit: line.unit,
          lastUnitPriceCents: line.unitPriceCents,
        })),
      });
      if (id) href = `/reorder?draft=${id}`;
      else result.text += " You've reached 10 open reorder drafts, so I didn't start another.";
    }
  }
  if (result.handoff) {
    const notice = await handoffNotice(context.user.contactId, message);
    const limited = await authLimited(request, context.user.contactId, "handoff");
    if (notice !== "same" && !limited) {
      await noteAuth(request, context.user.contactId, "handoff");
      await createHandoff({
        companyId: context.companyId,
        contactId: context.user.contactId,
        contactName: context.user.name,
        companyName: context.companyName || "Customer",
        question: message,
      });
      if (notice === "none" && emailConfigured()) {
        await sendEmail({
          to: STAFF_NOTIFY_EMAIL,
          subject: `Portal question from ${context.companyName}`,
          text: `${context.user.name} (${context.user.email}) asked:\n${message}\n\nThe assistant couldn't answer from their orders.`,
          html: `<p>${context.user.name} asked a question the assistant couldn't answer from their orders.</p>`,
        });
      }
    }
  }
  await rememberChat(context.user.contactId, context.companyId, "user", message);
  await rememberChat(context.user.contactId, context.companyId, "assistant", result.text);
  return json({ reply: result.text, href });
}
