import { seeOther } from "@/lib/redirect";
import { blankBody, readBody } from "@/lib/body";
import { requireCompany } from "@/lib/session";
import { deleteUsual } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireCompany(request);
  if (viewer instanceof Response) return viewer;
  const body = await readBody(request).catch(() => blankBody());
  if (body.intent !== "delete") return seeOther("/lists");
  const { id } = await context.params;
  if (/^list_[\w-]+$/.test(id) || /^[\w-]+$/.test(id)) {
    await deleteUsual(viewer.companyId!, id);
  }
  return seeOther("/lists");
}
