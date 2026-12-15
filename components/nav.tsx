"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const CUSTOMER = [
  ["/projects", "Projects"],
  ["/orders", "Orders"],
  ["/reorder", "Reorder"],
  ["/assistant", "Assistant"],
];

const STAFF = [
  ["/admin/submissions", "Stages"],
  ["/admin", "Requests"],
  ["/admin/customers", "Customers"],
];

export function Nav({ staff }: { staff?: boolean }) {
  const path = usePathname();
  const items = staff ? STAFF : CUSTOMER;
  return (
    <nav className="nav">
      {items.map(([href, label]) => {
        const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : undefined}>
            <strong>{label}</strong>
          </Link>
        );
      })}
    </nav>
  );
}
