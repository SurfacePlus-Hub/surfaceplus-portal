import Link from "next/link";
import { ShopFooter } from "@/components/shell";
import { PHONE_DISPLAY, PHONE_TEL, SHOP_ADDRESS } from "@/lib/policy";
import { getPortalContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const context = await getPortalContext();
  if (!context) return null;
  return (
    <>
      <h1>{context.companyName}</h1>
      <p>
        Signed in as {context.user.name}
        <br />
        <span className="quiet">{context.user.email}</span>
      </p>
      <div className="stack">
        <Link className="button secondary" href="/lists">
          Usual lists
        </Link>
        <a className="button secondary" href={`tel:${PHONE_TEL}`}>
          Call {PHONE_DISPLAY}
        </a>
        <form action="/api/auth/logout" method="post">
          <button className="button danger" type="submit">
            Sign out
          </button>
        </form>
      </div>
      <p className="footer-note">
        {SHOP_ADDRESS}. If something on an order looks wrong, call us. We&apos;d rather catch it before it hits the job.
      </p>
      <ShopFooter />
    </>
  );
}
