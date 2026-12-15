import Link from "next/link";
import { notFound } from "next/navigation";
import { getPortalContext } from "@/lib/session";
import { getSource } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function PhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await getPortalContext();
  if (!context?.companyId) return null;
  const order = await getSource().getOrder(context.companyId, id);
  if (!order?.photosHref) notFound();
  const sample = !order.id.startsWith("so_");
  return (
    <>
      <p className="kicker">{order.number}</p>
      <h1>Delivery photos</h1>
      <p>{order.jobName}</p>
      {sample ? (
        <>
          <div className="frames">
            <div className="frame">Shop floor, before it left</div>
            <div className="frame">Loaded for the job</div>
            <div className="frame">At the address</div>
          </div>
          <p className="quiet">Sample photos for this demo. Live photos stay on the job file, not in a public folder.</p>
        </>
      ) : (
        <p>Photos are on file for this delivery. Call us if you need them sent again.</p>
      )}
      <p>
        <Link className="button secondary" href={`/orders/${order.id}`}>
          Back to {order.number}
        </Link>
      </p>
    </>
  );
}
