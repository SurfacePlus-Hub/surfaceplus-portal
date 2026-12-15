import { sql } from "@/lib/db";
import { odooConfigured } from "@/lib/policy";
import { getSource } from "@/lib/source";

export const dynamic = "force-dynamic";

type Contact = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  company_id: string | null;
  company_name: string;
};

export default async function CustomersPage() {
  const live = odooConfigured();
  const contacts = await sql<Contact>(
    `select id, name, email, role, status, company_id, company_name
     from contacts
     where ($1::boolean = false or (role = 'staff' or (email not like '%.example' and company_id like 'odoo:%')))
     order by role desc, company_name, name`,
    [live],
  );
  const companies = live ? [] : await getSource().listCompanies();
  const groups = new Map<string, Contact[]>();
  for (const contact of contacts.filter((item) => item.role === "customer" && item.company_id)) {
    const key = contact.company_id as string;
    groups.set(key, [...(groups.get(key) ?? []), contact]);
  }
  return (
    <>
      <h1>Customers</h1>
      <p className="lede">Invite a contact with the email on their account, or turn portal access off.</p>
      <form className="card stack" action="/api/admin/customers" method="post">
        <h2 style={{ marginTop: 0 }}>Invite</h2>
        <label>
          Name
          <input name="name" required />
        </label>
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        {live ? (
          <p className="quiet">We&apos;ll match this email to the customer in Odoo.</p>
        ) : (
          <label>
            Company
            <select name="companyId" required>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="button" type="submit">
          Invite
        </button>
      </form>
      <div className="stack" style={{ marginTop: 16 }}>
        {[...groups.entries()].map(([companyId, people]) => (
          <article key={companyId} className="card">
            <div className="row">
              <h2 style={{ margin: 0 }}>{people[0]?.company_name}</h2>
              <form action="/api/admin/preview" method="post">
                <input type="hidden" name="companyId" value={companyId} />
                <button className="button secondary" type="submit">
                  Preview portal
                </button>
              </form>
            </div>
            {people.map((person) => (
              <div key={person.id} className="row" style={{ marginTop: 10 }}>
                <div>
                  <strong>{person.name}</strong>
                  <div className="quiet">
                    {person.email} · {person.status}
                  </div>
                </div>
                <form action={`/api/admin/customers/${person.id}`} method="post">
                  <input type="hidden" name="action" value={person.status === "active" ? "disable" : "enable"} />
                  <button className="button secondary" type="submit">
                    {person.status === "active" ? "Disable" : "Enable"}
                  </button>
                </form>
              </div>
            ))}
          </article>
        ))}
      </div>
      <h2>Staff</h2>
      <ul>
        {contacts
          .filter((contact) => contact.role === "staff")
          .map((contact) => (
            <li key={contact.id}>
              {contact.name} · {contact.email}
            </li>
          ))}
      </ul>
    </>
  );
}
