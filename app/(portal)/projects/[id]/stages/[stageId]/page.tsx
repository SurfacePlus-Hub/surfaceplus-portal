import { notFound, redirect } from "next/navigation";
import { StageEditor } from "@/components/stage-editor";
import { configFor, isTrackOnly, stageOf } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StagePage({ params }: { params: Promise<{ id: string; stageId: string }> }) {
  const { id, stageId } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const db = appPortal();
  const projects = await db.listProjects(actor);
  const project = projects.find((item) => item.id === id);
  if (!project) notFound();
  const config = await configFor(project.client_id);
  const stage = stageOf(config, stageId);
  const row = (await db.stages(actor, id)).find((item) => item.stage_id === stageId);
  if (!row) notFound();
  const locked = user.role !== "staff" && !["Draft", "Not started", "In progress"].includes(row.status);
  return (
    <StageEditor
      projectId={id}
      stageId={stageId}
      title={`Stage ${stage.number}. ${stage.title}`}
      trackOnly={isTrackOnly(stage)}
      locked={locked}
      choices={stage.choices ?? []}
      groups={stage.groups ?? []}
      optionLists={config.optionLists}
      coverageLists={config.coverageLists}
      applicability={row.applicability}
      status={row.status}
      neededBy={row.needed_by}
      notes={row.notes}
      draft={row.draft}
      odooQuote={row.odoo_quote}
      edited={Boolean(row.edited_at)}
    />
  );
}
