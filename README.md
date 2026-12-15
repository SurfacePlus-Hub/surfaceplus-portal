# Surface Plus builder portal

A phone-friendly portal for Surface Plus builders and contractors. Each signed-in company sees only its own jobs. Staff have a separate sign-in for the request queue, customer access, and a preview of any customer's portal.

Until the Odoo keys are added, the portal runs on sample builder companies (Oakridge Builders, Sierra Ridge Homes, and Capital City Remodel). Those records are fictional.

## What is live vs. waiting on keys

| Piece | Now | After secrets |
| --- | --- | --- |
| Sign-in | One-time code. On sample data the code is shown on the sign-in screen. | Resend emails the code. On-screen codes turn off. |
| Orders, prices, balances | Sample jobs | Read-only Odoo `sale.order`, `stock.picking`, `account.move`, `res.partner`, `product.product` |
| Plain-English stage | Stored on the sample job | Odoo plus ClickUp Fulfilment Stage, Production Status, Kitchen Stage, and material readiness. Supplier, brand, and our cost fields are never copied into the portal. |
| Reorder requests, usual lists, assistant handoffs | Saved in the app database | Same database. Still not a confirmed order. |
| Email to andrew@surfaceplus.net | Skipped, and the queue shows that | Sent through Resend |
| Odoo draft quotation | Off. `ENABLE_ODOO_DRAFT_QUOTES` is not set. | Still off until that flag is turned on in code. Approving a request never confirms an order. |

Customer prices and open balances are the only money shown. The Pay button goes to https://www.surfaceplus.net/pay.

## Secrets

Add these in the app's Secrets card. The portal keeps working on sample data until the Odoo trio is set.

- `ODOO_DB` — Odoo database name for https://surfaceplus.odoo.com
- `ODOO_USERNAME` — login of a user that can read sales, deliveries, invoices, contacts, and products
- `ODOO_API_KEY` — that user's Odoo API key
- `CLICKUP_API_TOKEN` — ClickUp API token for workspace `9009003906`
- `RESEND_API_KEY` — Resend API key for sign-in codes and reorder notifications
- `PORTAL_EMAIL_FROM` — a verified Resend sender, for example `Surface Plus <orders@surfaceplus.net>`

Use a read-only Odoo user if you have one. The portal does not create quotations unless `ENABLE_ODOO_DRAFT_QUOTES` is exactly `true`, and that switch is left unset.

## DNS

Publish the app first. In the app's Domain tab, add `b2b.surfaceplus.net`. Grok Build shows the CNAME target for this app. In GoDaddy, on `surfaceplus.net`, add:

- Type: CNAME
- Name: `b2b`
- Value: the target shown on the Domain tab
- TTL: 1 hour

Remove any older `b2b` record first. Leave MX and other mail records alone. Wait until the Domain tab says connected. Builders then open the portal at `https://b2b.surfaceplus.net` and sign in with the email on their account. A custom domain is public, so access cannot stay limited to the Grok team. The portal's own sign-in is what keeps each company in its own data.
