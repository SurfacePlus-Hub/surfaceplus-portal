import { assertCustomerSafe } from "@/lib/safety";
import { json, requireCompany } from "@/lib/session";
import { getSource } from "@/lib/source";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireCompany(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  if (!/^[\w:-]{1,80}$/.test(id)) return json({ error: "We can't find that order on your account." }, 404);
  try {
    const order = await getSource().getOrder(viewer.companyId!, id);
    if (!order || order.companyId !== viewer.companyId) {
      return json({ error: "We can't find that order on your account." }, 404);
    }
    assertCustomerSafe(order);
    return json({ order });
  } catch {
    return json({ error: "Orders aren't loading right now." }, 502);
  }
}
