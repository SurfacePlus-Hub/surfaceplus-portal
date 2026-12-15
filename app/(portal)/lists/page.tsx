import Link from "next/link";
import { listUsual } from "@/lib/store";
import { getPortalContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ListsPage() {
  const context = await getPortalContext();
  if (!context?.companyId) return null;
  const lists = await listUsual(context.companyId);
  return (
    <>
      <h1>Usual lists</h1>
      <p className="lede">Materials this company orders again and again.</p>
      <div className="stack">
        {lists.map((list) => (
          <article key={list.id} className="card">
            <h2 style={{ marginTop: 0 }}>{list.name}</h2>
            <ul>
              {list.lines.map((line, index) => (
                <li key={`${line.productId}-${index}`}>
                  {line.qty} {line.unit} {line.description}
                </li>
              ))}
            </ul>
            <div className="actions">
              <Link className="button" href={`/reorder?list=${list.id}`}>
                Reorder this list
              </Link>
              {context.preview ? null : (
                <form action={`/api/lists/${list.id}`} method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <button className="button danger" type="submit">
                    Delete
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}
      </div>
      {lists.length === 0 ? <p>Save a list from the reorder screen.</p> : null}
    </>
  );
}
