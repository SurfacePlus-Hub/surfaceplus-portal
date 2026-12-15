import { listHandoffs, listRequests, requestLines } from "@/lib/store";
import { draftQuotesEnabled } from "@/lib/policy";
import { usingSampleData } from "@/lib/source";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [requests, handoffs] = await Promise.all([listRequests(), listHandoffs()]);
  const pending = requests.filter((request) => request.status === "pending_review");
  const cards = await Promise.all(
    requests.map(async (request) => ({ request, lines: await requestLines(request.id) })),
  );
  return (
    <>
      <h1>Request queue</h1>
      <p className="lede">
        {pending.length} waiting for review. Approving a request does not create an order.
        {draftQuotesEnabled()
          ? " Draft quotations are turned on."
          : " Creating an Odoo draft quotation from here is turned off. Build the quote in Odoo after you approve it."}
      </p>
      {usingSampleData() ? <p className="quiet">Showing the sample queue until Odoo is connected.</p> : null}
      <div className="stack">
        {cards.map(({ request, lines }) => (
            <article key={request.id} className="card">
              <div className="row">
                <p className="kicker">{request.status.replaceAll("_", " ")}</p>
                <span className="quiet">{request.created_at.slice(0, 10)}</span>
              </div>
              <h2 style={{ marginTop: 0 }}>{request.company_name}</h2>
              <p>
                {request.contact_name} · {request.contact_email}
                <br />
                {request.job_label}
                <br />
                {request.method} {request.requested_date ? `· requested ${request.requested_date}` : ""}
                {request.source_order_number ? ` · from ${request.source_order_number}` : ""}
              </p>
              {request.notes ? <p>{request.notes}</p> : null}
              <ul>
                {lines.map((line, index) => (
                  <li key={`${request.id}-${index}`}>
                    {line.qty} {line.unit} {line.description}
                    {line.lastUnitPriceCents != null ? ` · last price $${(line.lastUnitPriceCents / 100).toFixed(2)}` : ""}
                  </li>
                ))}
              </ul>
              <p className="quiet">
                Email to andrew@surfaceplus.net: {request.notification_status}. Last price is a reference, not a quote.
              </p>
              {request.status === "pending_review" ? (
                <div className="actions">
                  <form action={`/api/admin/requests/${request.id}`} method="post">
                    <input type="hidden" name="action" value="approved" />
                    <button className="button" type="submit">
                      Approve for quoting
                    </button>
                  </form>
                  <form action={`/api/admin/requests/${request.id}`} method="post">
                    <input type="hidden" name="action" value="declined" />
                    <button className="button danger" type="submit">
                      Decline
                    </button>
                  </form>
                </div>
              ) : (
                <p>{request.staff_note}</p>
              )}
            </article>
        ))}
      </div>
      <h2>Assistant handoffs</h2>
      <div className="stack">
        {handoffs.length === 0 ? <p className="quiet">Nothing waiting.</p> : null}
        {handoffs.map((handoff) => (
          <article key={handoff.id} className="card">
            <p className="kicker">{handoff.status}</p>
            <p>
              <strong>{handoff.contact_name}</strong> · {handoff.company_name}
            </p>
            <p>{handoff.question}</p>
            {handoff.status === "open" ? (
              <form action={`/api/admin/handoffs/${handoff.id}`} method="post">
                <button className="button secondary" type="submit">
                  Mark handled
                </button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </>
  );
}
