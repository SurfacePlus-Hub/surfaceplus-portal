import Link from "next/link";
import { Nav } from "@/components/nav";
import { PHONE_DISPLAY, PHONE_TEL, SHOP_ADDRESS } from "@/lib/policy";

export function Shell({
  children,
  sample,
  preview,
  companyName,
  staff = false,
}: {
  children: React.ReactNode;
  sample?: boolean;
  preview?: boolean;
  companyName?: string | null;
  staff?: boolean;
}) {
  return (
    <div className="shell">
      <header className="topbar">
        <Link href={staff ? "/admin" : "/orders"} className="brand">
          <span className="mark">+</span>
          <span>
            <strong>Surface Plus</strong>
            <span>Builder portal</span>
          </span>
        </Link>
        <div className="top-meta">
          <p>
            {companyName || "Sacramento"}
            <br />
            <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a>
          </p>
          {staff ? (
            <form action="/api/auth/logout" method="post">
              <button className="signout" type="submit">
                Sign out
              </button>
            </form>
          ) : null}
        </div>
      </header>
      {sample ? (
        <p className="banner">Sample jobs for a click-through. These are not live customer orders.</p>
      ) : null}
      {preview ? (
        <div className="banner preview">
          <span>Previewing {companyName}. You are seeing only this builder&apos;s portal.</span>
          <form action="/api/admin/preview" method="post">
            <input type="hidden" name="intent" value="clear" />
            <button className="button secondary" type="submit">
              Exit preview
            </button>
          </form>
        </div>
      ) : null}
      <div className="frame">
        <Nav staff={staff} />
        <main className="main">{children}</main>
      </div>
    </div>
  );
}

export function ShopFooter() {
  return (
    <p className="footer-note">
      {SHOP_ADDRESS}
      <br />
      <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a>
      {" · "}
      <a href="https://www.surfaceplus.net">surfaceplus.net</a>
    </p>
  );
}
