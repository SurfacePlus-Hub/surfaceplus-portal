import { redirect } from "next/navigation";
import { getPortalContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const context = await getPortalContext();
  if (!context) redirect("/login");
  if (context.user.role === "staff" && !context.preview) redirect("/admin");
  redirect("/orders");
}
