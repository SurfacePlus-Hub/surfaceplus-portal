import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMoney, formatQty } from "@/lib/format";
import { PAY_URL, PHONE_DISPLAY } from "@/lib/policy";
import { getPortalContext } from "@/lib/session";
import { getSource } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await getPortalContext();
  if (!context?.companyId) return null;
  let order;
  try {
    order = await getSource().getOrder(context.companyId, id);
  } catch {
    return <p className="alert">We couldn&apos;t load that order. Call {PHONE_DISPLAY}.</p>;
  }
  if (!order) notFound();
  return (
    <>
      <p className="kicker">{order.number}</p>
      <h1>{order.jobName}</h1>
      <p className="quiet">{order.jobAddress}</p>
      <p>
        <span className="pill" data-stage={order.stage}>
          {order.stageLabel}
        </span>{" "}
        {order.invoice === "due" ? <span className="pill due">Invoice due</span> : null}{" "}
        {order.invoice === "paid" ? <span className="pill paid">Paid</span> : null}
      </p>
      <p>{order.stageDetail}</p>
      <p className="quiet">{order.placedOnLabel ? `Ordered ${order.placedOnLabel}. ` : null}{order.expectedLabel}</p>
      <div className="card row">
        <div>
          <p className="kicker">{order.totalCaption}</p>
          <p className="money" style={{ fontSize: 26, margin: 0 }}>
            {formatMoney(order.totalCents)}
          </p>
          {order.openBalanceCents > 0 ? <p>Open balance {formatMoney(order.openBalanceCents)}</p> : null}
        </div>
        {order.openBalanceCents > 0 ? (
          <a className="button copper" href={PAY_URL} target="_blank" rel="noopener noreferrer">
            Pay
          </a>
        ) : null}
      </div>
      <div className="actions">
        {order.photosHref ? (
          <Link className="button secondary" href={order.photosHref}>
            Delivery photos
          </Link>
        ) : null}
        <Link className="button" href={`/reorder?from=${order.id}`}>
          Reorder these items
        </Link>
      </div>
      <h2>Lines</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.id}>
              <td>
                {line.description}
                <div className="quiet">{formatMoney(line.unitPriceCents)} / {line.unit}</div>
              </td>
              <td>
                {formatQty(line.qty)} {line.unit}
              </td>
              <td className="money">{formatMoney(Math.round(line.qty * line.unitPriceCents))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="quiet">Prices shown are your prices. A reorder is not confirmed until we send pricing back.</p>
    </>
  );
}
