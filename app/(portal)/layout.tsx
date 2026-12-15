import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/policy";
import { getPortalContext } from "@/lib/session";
import { usingSampleData } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const context = await getPortalContext();
  if (!context) redirect("/login");
  if (context.user.role === "staff" && !context.preview) redirect("/admin");
  if (!context.companyId) {
    return (
      <Shell sample={usingSampleData()}>
        <h1>Account not linked</h1>
        <p>
          This sign-in isn&apos;t tied to a company yet. Call <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> and
          we&apos;ll connect it.
        </p>
      </Shell>
    );
  }
  return (
    <Shell sample={usingSampleData()} preview={context.preview} companyName={context.companyName}>
      {children}
    </Shell>
  );
}
