import { seeOther } from "@/lib/redirect";
import { blankBody, readBody } from "@/lib/body";
import { authLimited, consumeToken, noteAuth, rejectCrossSite, startSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = rejectCrossSite(request);
  if (denied) return denied;
  const body = await readBody(request).catch(() => blankBody());
  if (await authLimited(request, "", "confirm")) return seeOther("/login?expired=1");
  const user = await consumeToken(body.token ?? "");
  if (!user) {
    await noteAuth(request, "", "confirm");
    return seeOther("/login?expired=1");
  }
  await startSession(user.contactId, request);
  const next = user.role === "staff" ? "/admin" : "/orders";
  return seeOther(next);
}
