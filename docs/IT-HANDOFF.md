# Apis: IT setup guide

Apis is the aide-de-camp's workspace: the Student Advisory Council, the Attorney General's vehicle and mileage log, a
briefing card for every event, photos, thank-you notes and birthdays. It opens from a tab in **Deseret Docket**.

Today it is a working prototype on Cloudflare, with its code on GitHub. Until the jobs below are done, it runs on sample
data and keeps what people type in their own browser. Everything the jobs turn on is already built; none of them needs
new code, except the options marked in Appendix D.

---

## The short version

| # | Job | Who | Needed for |
| --- | --- | --- | --- |
| 1 | Connect Apis to Deseret Docket | Whoever runs Cloudflare | Sign-in and permission |
| 2 | Add the database and file storage | Whoever runs Cloudflare | Saving anything for real; the public forms |
| 3 | Create the Microsoft app registration | Entra admin + Exchange admin | Outlook email and calendars |
| 4 | Let Apis write in the mileage workbook | SharePoint admin | The mileage log |
| 5 | Add a Google Maps key (optional) | Whoever holds the office's Google Cloud account | Exact driving miles |
| 6 | Put the three forms on the public website | Web team | Applications, permission forms, event requests |
| 7 | Host it, back it up, set how long to keep records | Platform team + records officer | Running it in-house |

Do jobs 1 and 2 first, and **before any real student's information goes in**. Jobs 3 to 6 can be done in any order.
Each section ends with **Done when**, so you know it worked. Settings are collected in **Appendix A**, and decisions
for IT or leadership in **Appendix D**.

---

## 1. Connect Apis to Deseret Docket

Apis has no usernames or passwords of its own. It opens for one person, the aide-de-camp: whoever has **Executive →
Aide-de-camp** as their section in Deseret Docket. Docket checks that on every request and passes the person's name and work
email along to Apis with a shared key. Apis uses them on its forms and emails, so nothing has to change here when the aide does.

1. Make one long random string (40 or more characters). For example: `openssl rand -hex 32`.
2. In the **Apis** project, add it as a secret named `DOCKET_KEY`.
3. In the **Deseret Docket** project, add the same string as a secret named `APIS_KEY`.
4. Redeploy both.
5. In Deseret Docket: **Admin → Accounts → Edit → Section → Aide-de-camp**. Only an admin can set it, and giving it to someone
   takes it off whoever had it.

From then on, Apis's own address sends people to Deseret Docket. Only the three public forms still open there.

If the office changes Docket's address, add it to Apis as `DOCKET_URL`. If Apis moves, add its new address to Docket as
`APIS_ORIGIN`. Apis reads the aide-de-camp's name and work email from Docket's `/apis/aide`, which is open to anyone because the
public forms print the same two things.

**Done when:** the aide-de-camp opens the tab and sees Apis; an admin who isn't the aide has no tab, and going to
`/apis/` tells them who it's for; and opening Apis's own address in a private window goes to Docket's sign-in page.

---

## 2. Add the database and file storage

1. Create a D1 database, for example `apis`, and bind it to the Apis project as **`DB`**. The tables are made the first
   time it's used (`schema.sql` lists them).
2. Create an R2 bucket, for example `apis-files`, and bind it as **`SLIPS`**. Keep public access **off**. It holds signed
   permission forms.
3. Redeploy.

What moves into the database: the roster, roll, legacy projects, briefing cards, agendas, parking notes, the vehicle and
every setting. The first person to open Apis after this uploads what was saved in their browser; after that, the
next aide sees the same copy. If two people change something at once, the second is shown the newer copy instead of
erasing it.

**Done when:** **Apiary → Your data** says everything is saved in the office's database, a change made on one computer
shows on another after a reload, and a test permission form sent from a phone appears in **Teneral → Permission slips**.

---

## 3. Create the Microsoft app registration

One registration covers email and calendars. Nothing Microsoft-related runs in the browser.

1. Entra admin center → **App registrations** → **New registration**. Name it **Apis**, **this organization only**.
2. **Certificates & secrets** → create a client secret. Put a reminder on the calendar to replace it before it expires.
3. **API permissions** → **Microsoft Graph** → **Application** permissions:

   | Permission | Why |
   | --- | --- |
   | `Mail.Read` | Find legacy project proposals and signed forms in the coordinator's inbox |
   | `Mail.Send` | Send council reminders, briefs and thank-you notes from the coordinator's mailbox |
   | `Calendars.ReadWrite` | Read the coordinator's and the Attorney General's calendars; add events made in Apis |
   | `Sites.Selected` | Write in the one SharePoint site with the mileage log (job 4) |

4. Press **Grant admin consent**.
5. **Limit it to two mailboxes.** Without this step, those permissions reach every mailbox in the office. In Exchange
   Online PowerShell:

   ```powershell
   New-DistributionGroup -Name "Apis Mailboxes" -Type Security -Members <coordinator>@agutah.gov, <attorney general>@agutah.gov
   New-ApplicationAccessPolicy -AppId <client ID> -PolicyScopeGroupId "Apis Mailboxes" -AccessRight RestrictAccess -Description "Apis uses only these mailboxes"
   ```

   (Exchange's newer **RBAC for Applications** does the same job, and can also give read-only access to the Attorney
   General's calendar without any access to that mailbox's email. Prefer it if you can; see Appendix D.)

6. Add the three Microsoft settings and `MS_AG_MAILBOX` (Appendix A), then redeploy. Email is sent from the signed-in
   aide-de-camp's own mailbox. When a new aide starts, swap the member of the **Apis Mailboxes** group.

**Done when:** the first command says *Granted* and the second *Denied*, the masthead in Apis says **Microsoft 365
connected**, **Comb** shows this week's real events, and a test email sent from Apis is in the coordinator's Sent Items.

```powershell
Test-ApplicationAccessPolicy -Identity <coordinator>@agutah.gov -AppId <client ID>
Test-ApplicationAccessPolicy -Identity someone.else@agutah.gov -AppId <client ID>
```

---

## 4. Let Apis write in the mileage workbook

Each week, Swarm works out the driving from the Attorney General's calendar and adds rows to the shared **AG Mileage
Log** workbook. It writes under the last used row of the month's sheet and changes nothing else.

1. Keep the workbook on a SharePoint team site, not a personal OneDrive.
2. Give the app **write** access to that one site:

   ```http
   POST https://graph.microsoft.com/v1.0/sites/{site-id}/permissions
   { "roles": ["write"], "grantedToIdentities": [{ "application": { "id": "<client ID>", "displayName": "Apis" } }] }
   ```

3. In Apis, the aide-de-camp pastes the workbook's Share link in **Apiary → Settings → Swarm**, the same way as the shared
   workbooks in Deseret Docket. Nothing else to look up.

The link changes when a new year's workbook is made, so the aide pastes the new one each January. (If share links are blocked for
apps, set `MS_MILEAGE_DRIVE_ID` and `MS_MILEAGE_ITEM_ID` instead and leave the link empty.)

**Done when:** **Swarm → Add trips** adds a test row to the right month, in the right columns.

---

## 5. Google Maps key (optional)

Without a key, Swarm estimates miles and people can correct them. With one, it uses real driving distances.

1. In Google Cloud, enable the **Routes API** and create a key limited to that API.
2. Add it to the Apis project as a secret named `GOOGLE_MAPS_KEY`, and set a monthly budget alert.

**Done when:** **Apiary → Connections** shows Google Maps as connected.

---

## 6. Put the three forms on the public website

These stay open to everyone, because students, parents and event hosts don't have office accounts.

| Page | What it's for | Where it lands |
| --- | --- | --- |
| `/apply.html` | Student Advisory Council application | Teneral → Applications |
| `/permission.html` | Parent permission and photo release, signed online | Teneral → Permission slips |
| `/request.html` | Requests for the Attorney General | Comb → Event requests |

Link to them, or embed them (Teneral and Comb each have a **Copy embed code** button). Each address can send at most 10
forms an hour. Set `APPLY_OPENS` and `APPLY_CLOSES` so the application closes by itself, and `PUBLIC_URL` to the address
the forms are at, so the links in emails to parents are right.

**Done when:** each form is sent once from outside the office network and shows up in Apis.

---

## 7. Host it, back it up, keep records

### What it's made of

| Part | What it does | Today |
| --- | --- | --- |
| Website (`site/`) | The pages. Plain HTML, CSS and JavaScript; nothing to build. | Cloudflare Pages |
| Server code (`functions/`) | Checks who's asking, saves data, talks to Microsoft and Google | Cloudflare Pages Functions |
| Database | Everything typed into Apis, plus what the forms send | Cloudflare D1 (SQLite) |
| File storage | Uploaded and signed permission forms | Cloudflare R2 |

There are no scheduled jobs. Reminders show as due in Apis, and a person sends them.

### In-house

Use whatever was chosen for Deseret Docket, since the two are built the same way: run the server code on `workerd`, or
move it to Node.js. Send `/api/*` to the server code, serve `site/` as files, and point `DB` and `SLIPS` at a SQLite file
and a private folder. Docket's server needs to be able to reach Apis's address; staff don't.

### Backups and records

Back up the database and the file storage together every night, and keep at least 30 days. D1's Time Travel covers the
database only; R2 files need their own copy. A person can also export everything from **Apiary → Your data**.

**Done when:** last night's backup restores to a copy, and a retention period is written down (Appendix D).

---

## Appendix A. Settings

On Cloudflare: **Workers & Pages → apis → Settings → Variables and Secrets** (type Secret). Never put them in the code.

| Setting | From job | What it is |
| --- | --- | --- |
| `DOCKET_KEY` | 1 | The random string shared with Deseret Docket, where it's named `APIS_KEY` |
| `DOCKET_URL` | 1 | Docket's address, only if it isn't `https://deseret-docket.pages.dev` |
| `DB`, `SLIPS` | 2 | Bindings, not secrets: the database and the file storage |
| `MS_TENANT_ID` | 3 | The office's Entra tenant ID |
| `MS_CLIENT_ID` | 3 | The Apis app's client ID |
| `MS_CLIENT_SECRET` | 3 | The app's client secret (replace it before it expires) |
| `MS_MAILBOX` | — | Leave it out. Only to send from a different mailbox than the aide-de-camp's own. |
| `MS_AG_MAILBOX` | 3 | The Attorney General's mailbox, for the calendar |
| `MS_MILEAGE_DRIVE_ID`, `MS_MILEAGE_ITEM_ID` | — | Only if the workbook's Share link can't be used (job 4) |
| `GOOGLE_MAPS_KEY` | 5 | Optional: driving miles |
| `APPLY_OPENS`, `APPLY_CLOSES` | 6 | The application window, as `YYYY-MM-DD` |
| `PUBLIC_URL` | 6 | The address the public forms are at, ending in `/` |
| `APIS_ADMINS` | — | Only without Docket: staff emails allowed in, with Cloudflare Access in front of the site. Ignored once `DOCKET_KEY` is set. |

## Appendix B. Checklist to confirm everything works

1. Open Apis from the Deseret Docket tab as the aide-de-camp; check that an admin who isn't the aide can't (job 1).
2. Turn **Sample data** off. Add a test member, then see them from a second computer (job 2).
3. Send one of each public form from a phone, off the office network (jobs 2 and 6).
4. In Teneral, press **Check Outlook**. A test email with "legacy project" in the subject appears (job 3).
5. In Comb, make a test event on the coordinator's calendar and see it in Outlook, then delete it (job 3).
6. In Swarm, add a test trip and find it in the workbook, then delete the row (job 4).
7. Restore a backup to a copy (job 7).

## Appendix C. Security and privacy

- **Students are minors.** Apis holds their names, birthdates, addresses, schools and parents' contact details, and their
  parents' signatures. Don't enter real records until jobs 1 and 2 are done.
- Once the database is connected, nothing is left in the browser. Before that, data sits unencrypted in one browser, so
  the aide should export a backup, let it upload, and then delete the exported file.
- Apis also shows the Attorney General's schedule. Treat access to it like access to that calendar.
- Every private request is checked twice: Docket checks the position, and Apis checks the shared key. If the key leaks,
  replace it in both projects; the old one stops working at once.
- Inside Docket, Apis runs on Docket's own address. Review changes to the Apis code with the same care as Docket's.
- The public forms only accept what they ask for, check file types and sizes, and can't read anything back.
- Apis doesn't send information to any AI service. **Copy prompt for Claude** in Teneral only copies text; a person
  decides whether to paste it anywhere, and shouldn't paste students' personal information.
- Importing an Excel file loads the SheetJS library from `cdnjs.cloudflare.com`, and the headings use a Google font. If
  the intranet blocks outside sites, host both locally.

## Appendix D. Decisions needed

| # | Decision | Who |
| --- | --- | --- |
| 1 | Who the aide-de-camp is, and which admins may set it | Leadership |
| 2 | Whether the app may write to the Attorney General's calendar, or only read it | Leadership and IT |
| 3 | How long to keep applications, permission forms and past members' records | Records officer |
| 4 | Whether the public forms live on the office website or at Apis's address | Web team |
| 5 | Whether anyone besides the aide-de-camp should ever open Apis. Today it's one person; changing that needs a small code change. | Leadership |
| 6 | Whether reminders should go out by themselves. That needs a small scheduled job, which isn't built. | The aide-de-camp and IT |
| 7 | Client secret or certificate, and who replaces it before it expires | IT |
