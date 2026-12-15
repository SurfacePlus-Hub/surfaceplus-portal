import { samplePicks } from "@/lib/policy";
import { json } from "@/lib/session";
import { usingSampleData } from "@/lib/source";

export const runtime = "nodejs";

export function GET() {
  return json({ sample: usingSampleData(), picks: samplePicks() });
}
