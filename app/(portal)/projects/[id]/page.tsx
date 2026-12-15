import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { configFor, isTrackOnly } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const db = appPortal();
  let stages;
  try {
    stages = await db.stages(actor, id);
  } catch {
    notFound();
  }
  const clientId = user.role === "staff" ? (await db.listProjects(actor)).find((item) => item.id === id)?.client_id : user.companyId;
  if (!clientId) notFound();
  const config = await configFor(clientId);
  const byId = new Map(stages.map((row) => [row.stage_id, row]));
  return (
    <div className="stack">
      <h1>Project stages</h1>
      <p className="quiet">{db.summary(config, stages)}</p>
      {config.stages.map((stage) => {
        const row = byId.get(stage.id);
        const label = row?.applicability === "not_ordering" ? "Not ordering" : row?.status ?? "Not decided";
        return (
          <article key={stage.id} className={row?.applicability === "not_ordering" ? "card muted" : "card"}>
            <div className="row">
              <h2>Stage {stage.number}. {stage.title}</h2>
              <span className={`chip ${chipClass(label)}`}>{label}</span>
            </div>
            <p className="quiet">{isTrackOnly(stage) ? "Track only. Status, needed by, notes, and optional PDFs." : stage.description}</p>
            {row?.edited_at ? <p className="quiet">Edited by Surface Plus</p> : null}
            <Link className="button secondary" href={`/projects/${id}/stages/${stage.id}`}>Open stage</Link>
          </article>
        );
      })}
      <Link href={`/projects/${id}/messages`}>Messages</Link>
    </div>
  );
}

function chipClass(label: string): string {
  return label.toLowerCase().replace(/[^a-z]+/g, "-");
}
