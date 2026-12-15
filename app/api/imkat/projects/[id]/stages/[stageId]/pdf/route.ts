import { configFor } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string; stageId: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id, stageId } = await context.params;
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const db = appPortal();
  const project = (await db.listProjects(actor)).find((item) => item.id === id);
  if (!project) return new Response("Not found", { status: 404 });
  const row = (await db.stages(actor, id)).find((item) => item.stage_id === stageId);
  if (!row?.submission) return new Response("Not found", { status: 404 });
  const config = await configFor(project.client_id);
  const pdf = db.pdf(config, project, stageId, row);
  return new Response(Buffer.from(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${stageId}.pdf"` },
  });
}
