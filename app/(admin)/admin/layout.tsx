import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { getSessionUser } from "@/lib/session";
import { usingSampleData } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "staff") redirect("/orders");
  return (
    <Shell staff sample={usingSampleData()} companyName="Staff">
      {children}
    </Shell>
  );
}
