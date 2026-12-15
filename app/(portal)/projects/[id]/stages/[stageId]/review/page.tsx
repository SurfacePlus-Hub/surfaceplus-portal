import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-stage";
import { configFor, stageOf } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ params }: { params: Promise<{ id: string; stageId: string }> }) {
  const { id, stageId } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const db = appPortal();
  const project = (await db.listProjects(actor)).find((item) => item.id === id);
  if (!project) notFound();
  const config = await configFor(project.client_id);
  const stage = stageOf(config, stageId);
  const row = (await db.stages(actor, id)).find((item) => item.stage_id === stageId);
  if (!row) notFound();
  if (user.role !== "staff") await db.markReviewed(actor, id, stageId);
  const draft = db.parseDraft(row.draft);
  return (
    <div className="stack">
      <h1>Review {stage.title}</h1>
      <p>Needed by {row.needed_by || "not set"}.</p>
      <ul>
        {Object.entries(draft.choices).map(([key, value]) => <li key={key}>{key}: {value}</li>)}
        {Object.entries(draft.rows).map(([group, rows]) => <li key={group}>{group}: {rows.length} rows</li>)}
      </ul>
      <p className="quiet">Submitting locks this stage. You can still send a message.</p>
      <SubmitButton projectId={id} stageId={stageId} />
      <Link href={`/projects/${id}/stages/${stageId}`}>Back</Link>
    </div>
  );
}
