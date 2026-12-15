import Link from "next/link";

export default function NotFound() {
  return (
    <div className="login">
      <h1>We can&apos;t find that</h1>
      <p>It may belong to another account, or the link is old.</p>
      <Link className="button" href="/orders">
        Back to orders
      </Link>
    </div>
  );
}
