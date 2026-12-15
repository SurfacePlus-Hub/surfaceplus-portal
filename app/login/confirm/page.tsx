import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="login">
      <p className="kicker">Surface Plus</p>
      <h1>Confirm sign-in</h1>
      <p className="lede">This link signs you in to your company&apos;s portal.</p>
      <form className="login-card stack" action="/api/auth/confirm" method="post">
        <input type="hidden" name="token" value={token ?? ""} />
        <button className="button full" type="submit">
          Sign in
        </button>
      </form>
      <p className="footer-note">
        <a href="/login">Use a code instead</a>
      </p>
    </div>
  );
}
