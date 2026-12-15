import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { ShopFooter } from "@/components/shell";
import { devCodeRevealEnabled, GUIDING_LINE, PHONE_DISPLAY, PHONE_TEL, samplePicks } from "@/lib/policy";
import { getPortalContext } from "@/lib/session";
import { usingSampleData } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const context = await getPortalContext();
  if (context?.user.role === "staff" && !context.preview) redirect("/admin");
  if (context?.companyId === "imkat" || context?.companyId === "sample-builder-b") redirect("/projects");
  if (context?.companyId) redirect("/orders");
  const sample = usingSampleData();
  const revealCodes = devCodeRevealEnabled() && sample;
  return (
    <div className="login">
      <img src="/brand/surface_plus_logo_full.png" alt="Surface Plus flooring and more" className="logo-full" />
      <h1>Builder portal</h1>
      <p className="lede">Sign in with the email we have on your account. We&apos;ll send a one-time code. No password.</p>
      {sample ? (
        <p className="banner">
          Sample companies only. These are not live customer orders.
          {revealCodes ? " The sign-in code appears on this screen." : ""}
        </p>
      ) : null}
      <div className="login-card">
        {expired ? <p className="alert">That sign-in link expired. Request a new code.</p> : null}
        <LoginForm picks={samplePicks()} sample={sample} />
      </div>
      <p className="footer-note">
        If we don&apos;t have your email yet, call <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a>.
        <br />
        {GUIDING_LINE}
      </p>
      <ShopFooter />
    </div>
  );
}
