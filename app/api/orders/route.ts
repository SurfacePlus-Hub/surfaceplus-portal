import { assertCustomerSafe } from "@/lib/safety";
import { json, requireCompany } from "@/lib/session";
import { getSource } from "@/lib/source";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await requireCompany(request);
  if (context instanceof Response) return context;
  try {
    const orders = await getSource().listOrders(context.companyId!);
    assertCustomerSafe(orders);
    return json({ orders });
  } catch {
    return json({ error: "Orders aren't loading right now." }, 502);
  }
}
