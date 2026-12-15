import { PayloadTooLarge, readLimitedJson } from "@/lib/body";
import { configFor, loadConfigs } from "@/lib/imkat-config";
import { appPortal } from "@/lib/imkat-app";
import { json, requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  const projects = await appPortal().listProjects(actor);
  return json({ projects });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (user.role !== "customer" || !user.companyId) return json({ error: "Sign in as a builder." }, 403);
  let body: Record<string, string>;
  try {
    body = (await readLimitedJson(request)) as Record<string, string>;
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "That request is too large." }, 413);
    return json({ error: "Check the request and try again." }, 400);
  }
  const config = await configFor(user.companyId);
  const id = await appPortal().createProject(
    { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId },
    config,
    {
      name: body.name ?? "",
      job_number: body.jobNumber ?? "",
      address: body.address ?? "",
      warranty_name: body.warrantyName ?? "",
      warranty_phone: body.warrantyPhone ?? "",
      warranty_email: body.warrantyEmail ?? "",
      drive_link: body.driveLink ?? "",
    },
  );
  return json({ id, clients: (await loadConfigs()).map((item) => item.client.id) });
}
