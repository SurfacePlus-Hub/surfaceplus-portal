import { seeOther } from "@/lib/redirect";
import { clearSession, rejectCrossSite } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = rejectCrossSite(request);
  if (denied) return denied;
  await clearSession();
  return seeOther("/login");
}
