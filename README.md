# Apis

The aide-de-camp's workspace for the Office of the Utah Attorney General. It uses the same look as the office's other
tools (cream ground, navy masthead with a gold rule, serif headlines) but has its own name and its own mark: a
honeybee seen from above.

It opens from a tab in Deseret Docket, for one person: whoever's section there is **Executive → Aide-de-camp**. Their name and
work email come from Deseret Docket too (filled in from their Microsoft sign-in) and appear on every form and email, so nothing
changes here when the aide does.

It runs on Cloudflare Pages today and is built to move onto the office intranet later. Everything that touches
Microsoft 365 goes through one small backend (`functions/`), so connecting Outlook, the calendars and SharePoint Excel
is a settings change, not a rewrite.

## Tabs

| Tab | What it does |
| --- | --- |
| **Retinue** | The aide-de-camp guide, with an Edit button on every section: the night before, driving the AG, being the bodyman, taking media, special projects, conduct, after each event. Go-bag and before-event checklists, and the next three events from the AG's calendar. |
| **Teneral** | Student Advisory Council hub (aide-de-camp only): a map of the counties members come from, with counts; the public application form; approve or decline, then send every approval or decline at once as separate, personal emails you can edit; a sortable roster with slip status, excusal emails read from Outlook, legacy-project tiles with suggested comments from your past comments (no grades), reminders to students who haven't submitted, meeting reminders a week before and the day of, attendance, and statewide school outreach. |
| **Swarm** | Vehicles (registration, insurance, odometer, washes, what's due) and the mileage log built from the AG's calendar using the office rules, added to the shared mileage workbook on SharePoint (its Share link is in Apiary → Settings). |
| **Comb** | A briefing card per AG event (attendees and bios, talking points, logistics and timing), built from the calendar, editable, sent as one weekly email. |
| **Pollen** | Media from each event: the photo folder name (`MM.DD.YY; Event Name`), a checklist from shot to caption, and a caption prompt in the AG's voice. |
| **Nectar** | Thank-you notes after events, follow-ups the AG promised, and birthdays from the Elected Officials Contacts workbook. |
| **Apiary** | The guide and checklists, settings, the Microsoft 365 connection status, data backup, and the handbook for Apis and Deseret Docket. |

Every tab has the same **Walk me through it** button: a step-by-step walk-through of what the tab does once Microsoft 365 is
connected, and a button that loads sample data so the tab can be tried. Sample people, emails and events are made up
and labelled "sample".

## Files

- `site/index.html` – the app; `site/apply.html` – the public AGSAC application form (embed it on the public site with `?embed=1`)
- `site/css/apis.css` – the look
- `site/js/brand.js` – the Apis mark and the page icons (also `site/brand/*.svg`)
- `site/js/core.js` – saved data, router, dialogs, the Demo button, Outlook drafts
- `site/js/data.js` – defaults, known places for mileage, sample data
- `site/js/counties.js` – Utah's county outlines, and which county each city and school district is in
- `site/js/graph.js` – the browser side of the Microsoft 365 connection (falls back to sample data)
- `site/js/edit.js` – the text editor (guide, handbook, decision emails) and the cleaning of anything saved from it
- `site/js/form.js` – the application form: the council's Microsoft Forms questions, plus the in-person/virtual question (edit here to change it). The council year on both forms is `COHORT` in `core.js`
- `site/permission.html`, `site/js/permission.js`, `site/forms/` – the parent permission form, signed online and stamped onto the official PDF
- `site/request.html`, `site/js/request-form.js` – public requests for the Attorney General, which feed Comb
- `site/js/retinue.js`, `teneral.js`, `swarm.js`, `comb.js`, `extras.js` (Pollen, Nectar, Apiary)
- `functions/_middleware.js`, `functions/lib/who.js` – who may open what
- `tests/` – backend tests (`npm test`)
- `functions/api/[[route]].js` – the backend routes; `functions/lib/graph.js` – Microsoft Graph calls
- `functions/api/maps/miles.js` – driving miles from the Google Maps Routes API (needs the `GOOGLE_MAPS_KEY` secret)
- `docs/IT-HANDOFF.md` – what IT needs to do to make Apis fully work (also as a Word file)

## Deploying on Cloudflare Pages

1. In Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, pick this repository.
2. Framework preset: *None*. Build command: *(empty)*. Build output directory: `site`.
3. Deploy. The site works right away in demo mode.
4. Later: follow `docs/IT-HANDOFF.md`.

Until the database is connected, data is saved in the browser you use. Export a backup from **Apiary**.

The handbook for the next aide (how to change things, which file controls what, what to do each year) is in the site itself: **Apiary → Maintaining Apis and Deseret Docket**.
