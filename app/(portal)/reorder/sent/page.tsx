import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SentPage() {
  return (
    <>
      <p className="kicker">Request received</p>
      <h1>We&apos;ll confirm pricing and the date.</h1>
      <div className="ok">
        <p>This is not a confirmed order. Surface Plus will check the request, confirm pricing and the date, and follow up with you.</p>
      </div>
      <div className="actions">
        <Link className="button" href="/orders">
          Back to orders
        </Link>
        <Link className="button secondary" href="/reorder">
          Start another
        </Link>
      </div>
    </>
  );
}
