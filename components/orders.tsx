import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { PAY_URL } from "@/lib/policy";
import type { PortalOrder } from "@/lib/types";

export function BalanceBar({ orders }: { orders: PortalOrder[] }) {
  const open = orders.reduce((sum, order) => sum + order.openBalanceCents, 0);
  if (open <= 0) return <p className="quiet">No open balance on this account.</p>;
  return (
    <div className="card row">
      <div>
        <p className="kicker">Open balance</p>
        <p className="money" style={{ fontSize: 28, margin: 0 }}>
          {formatMoney(open)}
        </p>
      </div>
      <a className="button copper" href={PAY_URL} target="_blank" rel="noopener noreferrer">
        Pay
      </a>
    </div>
  );
}

export function OrderCard({ order }: { order: PortalOrder }) {
  return (
    <article className="card stack">
      <Link className="block" href={`/orders/${order.id}`}>
        <div className="row">
          <p className="kicker">{order.number}</p>
          {order.invoice === "due" ? <span className="pill due">Invoice due</span> : null}
          {order.invoice === "paid" ? <span className="pill paid">Paid</span> : null}
        </div>
        <h2 style={{ marginTop: 0 }}>{order.jobName}</h2>
        <p className="quiet" style={{ marginTop: 0 }}>
          {order.jobAddress}
        </p>
        <p>
          <span className="pill" data-stage={order.stage}>
            {order.stageLabel}
          </span>
        </p>
        <p>{order.expectedLabel}</p>
      </Link>
      <div className="row">
        <span>
          {order.openBalanceCents > 0 ? (
            <span className="money">Open {formatMoney(order.openBalanceCents)}</span>
          ) : (
            <span className="quiet">{order.totalCaption} {formatMoney(order.totalCents)}</span>
          )}
        </span>
        <span className="actions" style={{ marginTop: 0 }}>
          {order.openBalanceCents > 0 ? (
            <a className="button copper" href={PAY_URL} target="_blank" rel="noopener noreferrer">
              Pay
            </a>
          ) : null}
          {order.photosHref ? (
            <Link className="button secondary" href={order.photosHref}>
              Delivery photos
            </Link>
          ) : null}
        </span>
      </div>
    </article>
  );
}
