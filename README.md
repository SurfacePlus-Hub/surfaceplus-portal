# Surface Plus builder portal

A phone-friendly portal for Surface Plus builders and contractors. Each signed-in company sees only its own jobs. Staff have a separate sign-in for the request queue, customer access, and a preview of any customer's portal.

Until the Odoo keys are added, the portal runs on sample builder companies (Oakridge Builders, Sierra Ridge Homes, and Capital City Remodel). Those records are fictional.

## What is live vs. waiting on keys

| Piece | Now | After secrets |
| --- | --- | --- |
| Sign-in | One-time code emailed through Google Workspace SMTP. Until `SMTP_USER` and `SMTP_APP_PASSWORD` are set, sign-in returns "Sign-in is not yet configured." The published app never puts the code in the response. | Same email delivery. Live customers come from Odoo. |
| Orders, prices, balances | Sample jobs | Read-only Odoo `sale.order`, `stock.picking`, `account.move`, `res.partner`, `product.product` |
| Plain-English stage | Stored on the sample job | Odoo plus ClickUp Fulfilment Stage, Production Status, Kitchen Stage, and material readiness. Supplier, brand, and our cost fields are never copied into the portal. |
| Reorder requests, usual lists, assistant handoffs | Saved in the app database | Same database. Still not a confirmed order. |
| Email to andrew@surfaceplus.net | Skipped, and the queue shows that | Sent through Google Workspace SMTP |
| Odoo draft quotation | Off. `ENABLE_ODOO_DRAFT_QUOTES` is not set. | Still off until that flag is turned on in code. Approving a request never confirms an order. |

Customer prices and open balances are the only money shown. The Pay button goes to https://www.surfaceplus.net/pay.

## Secrets

Add these in the app's Secrets card. Orders stay on the fictional sample companies until the Odoo trio is set. Sign-in itself stays closed until Google Workspace SMTP is set.

- `ODOO_DB` — Odoo database name for https://surfaceplus.odoo.com
- `ODOO_USERNAME` — login of a user that can read sales, deliveries, invoices, contacts, and products
- `ODOO_API_KEY` — that user's Odoo API key
- `CLICKUP_API_TOKEN` — ClickUp API token for workspace `9009003906`
- `SMTP_USER` — Google Workspace mailbox that sends portal mail, expected `info@surfaceplus.net`. Create an app password for this account.
- `SMTP_APP_PASSWORD` — the 16-character Google app password for `SMTP_USER` (spaces are ignored). From the Google Account security page, App passwords.
- `SMTP_HOST` — optional SMTP host. Defaults to `smtp.gmail.com`.
- `SMTP_PORT` — optional SMTP port. Defaults to `465` (SSL). Use `587` for STARTTLS.
- `PORTAL_EMAIL_FROM` — the From line, for example `Surface Plus <info@surfaceplus.net>`. It must be `SMTP_USER` or a verified Workspace send-as alias. When unset, mail is sent as `Surface Plus <SMTP_USER>`.
- `STAFF_EMAILS` — comma-separated staff logins, for example `andrew@surfaceplus.net`. The app creates these accounts at runtime. They are not in the database migration.
- `PORTAL_PUBLIC_URL` — optional https origin for the confirm link in the sign-in email, for example `https://b2b.surfaceplus.net`. The link is omitted when this is unset. The app does not take the link from the browser's address.

Use a read-only Odoo user if you have one. The portal does not create quotations unless `ENABLE_ODOO_DRAFT_QUOTES` is exactly `true`, and that switch is left unset.

Sample companies use `.example` addresses only. Each email can be sent at most five codes in 15 minutes. Five wrong guesses use that code up, and a new one is required. Those limits are per email address and per caller, and the caller limit counts every address they try. Attempt rows older than the window are deleted. A sign-in request takes the same amount of time, and gives the same answer, whether or not that email has an account. Reorder requests are limited per person and per caller. A second request within 15 minutes is saved, and it does not send another email. Unanswered chat questions email staff at most once per person in 15 minutes, and that is also limited per caller. Each company can keep 20 usual lists of up to 40 materials, and each person can have 10 open reorder drafts. Every response sends `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`.

On-screen codes exist only on a local dev server: `NODE_ENV=development` and `PORTAL_DEV_REVEAL_CODES=true`. Leave that switch unset everywhere else. A published app ignores it.

## DNS

Publish the app first. In the app's Domain tab, add `b2b.surfaceplus.net`. Grok Build shows the CNAME target for this app. In GoDaddy, on `surfaceplus.net`, add:

- Type: CNAME
- Name: `b2b`
- Value: the target shown on the Domain tab
- TTL: 1 hour

Remove any older `b2b` record first. Leave MX and other mail records alone. Wait until the Domain tab says connected. Builders then open the portal at `https://b2b.surfaceplus.net` and sign in with the email on their account. A custom domain is public, so access cannot stay limited to the Grok team. The portal's own sign-in is what keeps each company in its own data.
