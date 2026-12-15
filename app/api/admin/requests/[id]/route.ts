import { seeOther } from "@/lib/redirect";
import { blankBody, readBody } from "@/lib/body";
import { requireStaff } from "@/lib/session";
import { updateRequest } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { id } = await context.params;
  const body = await readBody(request).catch(() => blankBody());
  if (!/^req_[\w-]+$/.test(id)) return seeOther("/admin");
  if (body.action === "approved") {
    await updateRequest(id, "approved", "Approved for quoting. This did not create an order. Build the quote in Odoo.");
  } else if (body.action === "declined") {
    await updateRequest(id, "declined", "Declined. The customer was not sent a quote from the portal.");
  }
  return seeOther("/admin");
}
