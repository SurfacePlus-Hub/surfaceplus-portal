import { seeOther } from "@/lib/redirect";
import { blankBody, readBody } from "@/lib/body";
import { sql } from "@/lib/db";
import { requireStaff, revokeSessions } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { id } = await context.params;
  const body = await readBody(request).catch(() => blankBody());
  const rows = await sql<{ role: string }>("select role from contacts where id = $1", [id]);
  if (rows[0]?.role !== "customer") return seeOther("/admin/customers");
  if (body.action === "disable") {
    await sql("update contacts set status = 'disabled' where id = $1", [id]);
    await revokeSessions(id);
  } else if (body.action === "enable") {
    await sql("update contacts set status = 'active' where id = $1", [id]);
  }
  return seeOther("/admin/customers");
}
