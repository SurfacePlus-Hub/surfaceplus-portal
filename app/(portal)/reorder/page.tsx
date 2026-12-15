import Link from "next/link";
import { ReorderForm } from "@/components/reorder-form";
import { readDraft, listUsual, type DraftLine } from "@/lib/store";
import { getPortalContext } from "@/lib/session";
import { getSource } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function ReorderPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; list?: string; draft?: string }>;
}) {
  const params = await searchParams;
  const context = await getPortalContext();
  if (!context?.companyId) return null;
  const source = getSource();
  const [orders, jobs, lists] = await Promise.all([
    source.listOrders(context.companyId),
    source.listJobs(context.companyId),
    listUsual(context.companyId),
  ]);
  let lines: DraftLine[] = [];
  let sourceLabel = "New request";
  let initialJobId: string | undefined;
  if (params.from) {
    const order = orders.find((item) => item.id === params.from);
    if (order) {
      sourceLabel = order.number;
      initialJobId = jobs.find((job) => job.label === order.jobName && job.address === order.jobAddress)?.id;
      lines = order.lines.map((line) => ({
        productId: line.productId,
        sku: line.sku,
        description: line.description,
        qty: line.qty,
        unit: line.unit,
        lastUnitPriceCents: line.unitPriceCents,
      }));
    }
  } else if (params.list) {
    const list = lists.find((item) => item.id === params.list);
    if (list) {
      sourceLabel = list.name;
      const catalog = await source.searchProducts(context.companyId, "");
      lines = list.lines.map((line) => {
        const priced = catalog.find((item) => item.id === line.productId);
        return { ...line, lastUnitPriceCents: priced?.lastUnitPriceCents ?? null };
      });
    }
  } else if (params.draft) {
    const draft = await readDraft(context.companyId, params.draft);
    if (draft) {
      sourceLabel = draft.sourceLabel;
      lines = draft.lines;
    }
  }

  return (
    <>
      <h1>Reorder</h1>
      <p className="lede">Copy a past order or a usual list, change the quantities, and send it for review.</p>
      {!params.from && !params.list && !params.draft ? (
        <div className="stack">
          <h2>From a past order</h2>
          {orders.map((order) => (
            <Link key={order.id} className="card block" href={`/reorder?from=${order.id}`}>
              <strong>{order.number}</strong>
              <div className="quiet">
                {order.jobName} · {order.lines.length} lines
              </div>
            </Link>
          ))}
          <h2>Usual lists</h2>
          {lists.length === 0 ? <p className="quiet">No saved lists yet.</p> : null}
          {lists.map((list) => (
            <Link key={list.id} className="card block" href={`/reorder?list=${list.id}`}>
              <strong>{list.name}</strong>
              <div className="quiet">{list.lines.length} items</div>
            </Link>
          ))}
          <p>
            <Link href="/lists">Manage lists</Link>
          </p>
        </div>
      ) : (
        <>
          <p className="quiet">Starting from {sourceLabel}.</p>
          <ReorderForm
            initialLines={lines}
            jobs={jobs}
            sourceLabel={sourceLabel}
            preview={context.preview}
            initialJobId={initialJobId}
          />
        </>
      )}
    </>
  );
}
