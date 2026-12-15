import { seeOther } from "@/lib/redirect";
import { blankBody, isJson, readBody } from "@/lib/body";
import { companyIsKnown, json, requireStaff, setPreviewCompany } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await readBody(request).catch(() => blankBody());
  const companyId = body.intent === "clear" ? null : body.companyId || null;
  if (companyId && !(await companyIsKnown(companyId))) {
    return json({ error: "That customer isn't on the portal." }, 404);
  }
  await setPreviewCompany(companyId, request);
  if (!isJson(request)) {
    return seeOther(companyId ? "/orders" : "/admin");
  }
  return json({ ok: true });
}
