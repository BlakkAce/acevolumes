# Phase 1 deploy — put the site + hidden studio online (Vercel)

Time needed: ~10 minutes. You need: this repo on GitHub (done —
github.com/BlakkAce/acevolumes) and a browser.

## 1. Create the Vercel account

- Go to vercel.com → **Sign Up** → **Continue with GitHub** → authorise.
- On the dashboard: **Add New… → Project** → find **acevolumes** → **Import**.
- Framework preset auto-detects **Next.js**. Don't change build settings.

## 2. Add the environment variables

Never write real values in this file: the repository can be read by others.
Open **Environment Variables** and add these for **Production**:

| Name | Value |
| --- | --- |
| `STUDIO_PATH` | A private address of two or more words, such as `two-words-42` |
| `SESSION_SECRET` | A random string of 64 characters |
| `DATABASE_URL` | From the Postgres (Neon) database, already set |
| `CRON_SECRET` | A random string. Monthly invoices and scheduled posts need it |
| `STUDIO_SETUP_CODE` | A new random code of 16 characters or more, used once |

Update the database (step 4) before you deploy.

## 3. Create the first admin

1. Open `https://your-site/<STUDIO_PATH>`. It shows **Create the first admin**.
2. Enter the setup code, your name, email and a password.
3. Remove `STUDIO_SETUP_CODE` from the environment variables. It stops working
   as soon as one account exists, so this is only tidiness.
4. Add everyone else under **Team**. Each person gets a private link to choose
   their own password.

## 4. The database (Neon)

- The site stays on the Neon database it already uses.
- Take a fresh backup first: GitHub, **Actions**, **Weekly database backup**, **Run workflow**.
- Then run `drizzle/0001` to `0004` in order, for example in Neon's SQL editor.
  They only add things and are safe to run twice. Deploy straight after.
- `0004` adds one payment for each invoice already marked paid. The real payment
  date is not known, so it uses the due date. Correct any that matter.

## Security notes

- Everyone signs in with their own email and password. Admins see everything.
  Team members do not see invoices, monthly plans, expenses, reports, settings or the team page, and cannot
  delete clients or deals, export the client list, or publish content.
- Sign-in is limited to 10 tries in 10 minutes. Sessions last 30 days.
- Switching off someone's access signs them out at once. Changing
  `SESSION_SECRET` signs everyone out.
- The website footer links to the sign-in page, so its address is public. The
  accounts are the protection. The studio sends `noindex` headers.
- The footer link is set when the site is built, so redeploy after changing
  `STUDIO_PATH`.

## Lead finder

1. Run `drizzle/0005_leads.sql`, then `drizzle/0006_automation.sql`, in Neon's SQL editor before deploying.
2. In Vercel add `LEADS_MAILBOX` (the address) and `LEADS_MAILBOX_PASSWORD` (a Google app password, not the normal one). Gmail and Google Workspace work as they are; for another provider add `LEADS_SMTP` and `LEADS_IMAP` as `host:port`.
3. In the studio, open Lead finder and fill in Sending. `CRON_SECRET` must exist. The automation switch on that page starts hourly runs (emails Monday to Friday, 13:00 to 22:00 UTC).
