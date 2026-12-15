import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { configFor, isTrackOnly } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { sql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OfficeProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "staff") redirect("/projects");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: null };
  const db = appPortal();
  const project = (await db.listProjects(actor)).find((item) => item.id === id);
  if (!project) notFound();
  const config = await configFor(project.client_id);
  const stages = await db.stages(actor, id);
  const edits = await sql<{ actor: string; field_name: string; old_value: string; new_value: string }>(
    "select actor, field_name, old_value, new_value from stage_edits where project_id = $1 order by created_at",
    [id],
  );
  return (
    <div className="stack">
      <h1>{project.name}</h1>
      <p className="quiet">{config.client.name}</p>
      {config.stages.map((stage) => {
        const row = stages.find((item) => item.stage_id === stage.id);
        return (
          <article key={stage.id} className="card">
            <h2>Stage {stage.number}. {stage.title}</h2>
            <p>{isTrackOnly(stage) ? "Track only" : "Form"} . {row?.status}</p>
            {row?.submission ? <a href={`/api/imkat/projects/${id}/stages/${stage.id}/pdf`}>Download PDF</a> : null}
          </article>
        );
      })}
      <h2>Edit log</h2>
      {edits.map((edit, index) => (
        <p key={index}>{edit.actor}: {edit.field_name} from {edit.old_value} to {edit.new_value}</p>
      ))}
      <Link href="/admin/submissions">Back</Link>
    </div>
  );
}
