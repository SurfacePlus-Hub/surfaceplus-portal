import { PayloadTooLarge, readLimitedJson } from "@/lib/body";
import { appPortal } from "@/lib/imkat-app";
import { json, requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await context.params;
  let body: { body?: string; stageId?: string };
  try {
    body = (await readLimitedJson(request)) as { body?: string; stageId?: string };
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "That request is too large." }, 413);
    return json({ error: "Message not sent. Retry." }, 400);
  }
  try {
    await appPortal().addMessage(
      { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId },
      id,
      body.stageId || null,
      body.body ?? "",
    );
    return json({ ok: true });
  } catch {
    return json({ error: "Message not sent. Retry." }, 400);
  }
}
