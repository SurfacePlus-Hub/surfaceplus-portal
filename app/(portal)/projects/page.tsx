import Link from "next/link";
import { redirect } from "next/navigation";
import { configFor } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "staff") redirect("/admin/submissions");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const db = appPortal();
  const projects = await db.listProjects(actor);
  const config = user.companyId ? await configFor(user.companyId).catch(() => null) : null;
  const cards = [];
  for (const project of projects) {
    const stages = await db.stages(actor, project.id);
    cards.push({ project, summary: config ? db.summary(config, stages) : "" });
  }
  return (
    <div className="stack">
      <div className="row">
        <h1>Projects</h1>
        <Link className="button" href="/projects/new">New project</Link>
      </div>
      <p className="quiet">{config ? config.client.name : "Builder"}</p>
      {cards.length === 0 ? <p>Start your first project.</p> : null}
      {cards.map(({ project, summary }) => (
        <Link key={project.id} href={`/projects/${project.id}`} className="card">
          <strong>{project.name}</strong>
          <p className="quiet">{project.address}</p>
          <span className="chip draft">{summary}</span>
        </Link>
      ))}
    </div>
  );
}
