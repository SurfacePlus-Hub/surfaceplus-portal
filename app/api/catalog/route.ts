import { json, requireCompany } from "@/lib/session";
import { getSource } from "@/lib/source";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await requireCompany(request);
  if (context instanceof Response) return context;
  const query = new URL(request.url).searchParams.get("q")?.slice(0, 60) ?? "";
  try {
    const items = await getSource().searchProducts(context.companyId!, query);
    return json(items);
  } catch {
    return json({ error: "Search isn't available right now." }, 502);
  }
}
