import { BalanceBar, OrderCard } from "@/components/orders";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/policy";
import { getPortalContext } from "@/lib/session";
import { getSource } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const context = await getPortalContext();
  if (!context?.companyId) return null;
  let orders;
  try {
    orders = await getSource().listOrders(context.companyId);
  } catch {
    return (
      <>
        <h1>Orders</h1>
        <p className="alert">We couldn&apos;t load orders just now. Call {PHONE_DISPLAY} and we&apos;ll look it up.</p>
      </>
    );
  }
  const active = orders.filter((order) => order.stage !== "delivered");
  const done = orders.filter((order) => order.stage === "delivered");
  return (
    <>
      <h1>{context.companyName}</h1>
      <p className="lede">Your jobs, in plain language. Dates are plans, not a clock time.</p>
      <BalanceBar orders={orders} />
      {orders.length === 0 ? (
        <p>
          No jobs on this account yet. Call <a href={`tel:${PHONE_TEL}`}>{PHONE_DISPLAY}</a> and we&apos;ll connect the
          right company.
        </p>
      ) : null}
      <div className="stack" style={{ marginTop: 14 }}>
        {active.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>
      {done.length ? (
        <>
          <h2>Delivered</h2>
          <div className="stack">
            {done.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
