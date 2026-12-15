import { readBody } from "@/lib/body";
import { clampText } from "@/lib/safety";
import { json, requireCompany } from "@/lib/session";
import { getSource } from "@/lib/source";
import { countUsual, MAX_LIST_LINES, MAX_USUAL_LISTS, priceLines, saveUsual } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = await requireCompany(request);
  if (context instanceof Response) return context;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "Name the list and add materials." }, 400);
  const name = clampText(body.name, 80);
  if (!name) return json({ error: "Name the usual list." }, 400);
  let incoming: { productId?: string; qty: number }[] = [];
  try {
    const parsed = JSON.parse(body.lines || "[]") as { productId?: string; qty?: number }[];
    incoming = parsed.map((line) => ({ productId: line.productId, qty: Number(line.qty) }));
  } catch {
    return json({ error: "Add at least one material." }, 400);
  }
  if (incoming.length > MAX_LIST_LINES) {
    return json({ error: "A usual list can have up to 40 materials." }, 400);
  }
  const lines = priceLines(await getSource().searchProducts(context.companyId!, ""), incoming);
  if (!lines) return json({ error: "Use materials this company has ordered before." }, 400);
  if ((await countUsual(context.companyId!)) >= MAX_USUAL_LISTS) {
    return json({ error: "You can keep 20 usual lists. Delete one to add another." }, 400);
  }
  const id = await saveUsual(context.companyId!, name, lines);
  return json({ id });
}
