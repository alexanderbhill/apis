# Connecting Apis to Microsoft 365 (for IT)

Apis works in demo mode with no setup. These steps turn on the real features. Nothing changes in the site's code.

## 1. Lock the site to the coordinator

Teneral holds students' and parents' contact information, so the app must not be public.

- **On Cloudflare:** Zero Trust → Access → Applications → add a self-hosted application for the Pages domain, with a
  policy that allows only the coordinator's office email (sign in with Microsoft Entra ID as the identity provider).
  Add a **bypass** policy for the public paths: `/apply.html`, `/css/*`, `/js/brand.js`, `/js/core.js`, `/js/data.js`,
  `/js/form.js` and `/api/apply`.
- **Settings → Environment variables:** `APIS_ADMINS` = the coordinator's email (comma-separate several). The backend
  only answers coordinator routes for these emails, read from Cloudflare Access's `Cf-Access-Authenticated-User-Email`.
- **On the intranet later:** put the site behind the intranet's single sign-on and pass the signed-in email in the same
  header (or change `who()` in `functions/api/[[route]].js`).

## 2. Storage for applications and permission slips

- Create a D1 database (for example `apis`) and bind it to the Pages project as **`DB`**. `schema.sql` has the table;
  the API also creates it on first use.
- Create an R2 bucket (for example `apis-slips`) and bind it as **`SLIPS`**.

## 3. Register the app in Microsoft Entra ID

1. Entra admin center → App registrations → New registration: *Apis*. Single tenant.
2. Certificates & secrets → new client secret.
3. API permissions → Microsoft Graph → **Application** permissions, then *Grant admin consent*:
   - `Mail.Read` – Teneral reads excusal and legacy-project emails (and attachments)
   - `Mail.Send` – emails go out from the coordinator's mailbox
   - `Calendars.ReadWrite` – read the coordinator's calendar (council meetings) and the AG's calendar (Comb, Swarm, Pollen, Nectar), and create the events made in Apis (Comb → New event, Teneral → Schedule a meeting, accepted event requests) on either calendar
   - `Files.ReadWrite.All` or `Sites.Selected` – write rows into the mileage workbook in SharePoint
4. **Limit the app to the right mailboxes** with an Exchange Online application access policy (or RBAC for
   Applications) scoped to the coordinator's mailbox and the AG's mailbox only.

## 4. Settings on the Pages project

| Name | Value |
| --- | --- |
| `MS_TENANT_ID` | Directory (tenant) ID |
| `MS_CLIENT_ID` | Application (client) ID |
| `MS_CLIENT_SECRET` | the client secret (as a secret) |
| `MS_MAILBOX` | the coordinator's mailbox, e.g. `ahill@agutah.gov` |
| `MS_AG_MAILBOX` | the AG's mailbox, for reading the AG's calendar (optional: without it, Apis looks for a calendar in the coordinator's mailbox whose name matches **Apiary → The AG's calendar**) |
| `MS_MILEAGE_DRIVE_ID` | drive ID of the SharePoint library holding *2026 AG Mileage Log* |
| `MS_MILEAGE_ITEM_ID` | item ID of the workbook |
| `APIS_ADMINS` | coordinator email(s) |
| `GOOGLE_MAPS_KEY` | optional: a Google Maps Platform key restricted to the Routes API (as a secret). Swarm then uses real driving miles. Steps: Swarm → Places & maps. |
| `APPLY_OPENS`, `APPLY_CLOSES` | the application window, as `YYYY-MM-DD` (for example `2027-08-01` and `2027-08-20`). Outside it, the public form says applications are closed. |

To find the drive and item IDs, open Graph Explorer and call
`GET /sites/{hostname}:/sites/{site-path}:/drive/root:/{path to workbook}` – the response has `id` (item) and
`parentReference.driveId`.

## 5. What turns on

- The banner in the masthead turns green ("Microsoft 365 connected").
- **Check Outlook** in Teneral reads the coordinator's inbox for excusals and legacy projects (Word and text attachments
  are read; PDFs show their name).
- Every **Open draft** button becomes **Send**, sending from `MS_MAILBOX` and saving to Sent Items.
- Comb, Swarm, Pollen, Nectar and Retinue read the AG's real calendar.
- **New event** in Comb and **Schedule a meeting** in Teneral create the event straight on the chosen Outlook calendar (with a Teams link if asked) instead of opening it in Outlook on the web.
- Swarm's **Add trips** writes rows under the last used row of the month's sheet (columns and sheet name are set in
  Apiary).
- Teneral's Applications list reads submissions from D1.

## Next steps worth building

- **Scheduled reminders:** a small Cloudflare Worker with a cron trigger (daily, 7 a.m. Mountain) that calls the same
  calendar and send functions, so council reminders go out even if nobody opens Apis.
- **Real drive distances:** an Azure Maps key for exact driving miles in Swarm.
- **Suggested comments from a language model:** send the rubric, the coordinator's past graded proposals and the new
  proposal to an approved AI service from the backend; Teneral already builds that prompt ("Copy prompt for Claude").
- **SharePoint photos:** create the event folder in the AG Photo Repository from Pollen and count its photos.
- **Shared data:** move the browser-saved data into D1 so it follows the coordinator across devices.
