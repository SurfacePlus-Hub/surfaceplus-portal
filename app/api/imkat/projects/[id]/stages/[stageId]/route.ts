import { PayloadTooLarge, readLimitedJson } from "@/lib/body";
import { STAFF_NOTIFY_EMAIL } from "@/lib/policy";
import { configFor } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { emptyDraft, type StageDraft } from "@/lib/stage-math";
import { json, requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string; stageId: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id, stageId } = await context.params;
  let body: { intent?: string; applicability?: string; neededBy?: string; notes?: string; draft?: StageDraft };
  try {
    body = (await readLimitedJson(request)) as { intent?: string; applicability?: string; neededBy?: string; notes?: string; draft?: StageDraft };
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "That request is too large." }, 413);
    return json({ error: "Check the request and try again." }, 400);
  }
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const projects = await appPortal().listProjects(actor);
  const project = projects.find((item) => item.id === id);
  if (!project) return json({ error: "Not found." }, 404);
  const config = await configFor(project.client_id);
  const db = appPortal();
  try {
    if (body.intent === "applicability") {
      await db.setApplicability(actor, config, id, stageId, body.applicability || "undecided");
      return json({ ok: true });
    }
    if (body.intent === "submit") {
      const result = await db.submitStage(actor, config, id, stageId, STAFF_NOTIFY_EMAIL);
      if (!result.ok) return json({ errors: result.errors }, 400);
      return json({ ok: true });
    }
    await db.saveStage(actor, config, id, stageId, { neededBy: body.neededBy, notes: body.notes, draft: body.draft ?? emptyDraft() });
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error && error.message === "locked" ? "This stage is locked." : "Changes haven't saved. Retry.";
    return json({ error: message }, 400);
  }
}
