import { seeOther } from "@/lib/redirect";
import { requireStaff } from "@/lib/session";
import { closeHandoff } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { id } = await context.params;
  if (/^hand_[\w-]+$/.test(id)) await closeHandoff(id);
  return seeOther("/admin");
}
