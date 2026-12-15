import { notFound, redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { appPortal } from "@/lib/imkat-app";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const actor = { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId };
  try {
    await appPortal().stages(actor, id);
  } catch {
    notFound();
  }
  const messages = await sql<{ sender_name: string; sender_role: string; body: string }>(
    "select sender_name, sender_role, body from project_messages where project_id = $1 order by created_at",
    [id],
  );
  return (
    <div className="stack">
      <h1>Messages</h1>
      {messages.map((message, index) => (
        <article key={index} className="card">
          <strong>{message.sender_role}</strong>
          <p>{message.body}</p>
        </article>
      ))}
    </div>
  );
}
