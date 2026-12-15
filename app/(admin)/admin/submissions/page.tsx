import Link from "next/link";
import { redirect } from "next/navigation";
import { loadConfigs } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SubmissionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "staff") redirect("/projects");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const projects = await appPortal().listProjects(actor);
  const configs = await loadConfigs();
  return (
    <div className="stack">
      <h1>Submissions</h1>
      <p className="quiet">Clients: {configs.map((item) => item.client.name).join(", ")}</p>
      {projects.map((project) => (
        <Link key={project.id} href={`/admin/projects/${project.id}`} className="card">
          <strong>{project.name}</strong>
          <p className="quiet">{project.client_id}</p>
        </Link>
      ))}
    </div>
  );
}
