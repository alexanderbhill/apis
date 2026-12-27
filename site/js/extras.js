/* Pollen (media from AG events), Nectar (relationships: thank-you notes and birthdays), Apiary (settings). */
'use strict';

/* ---------- Pollen ---------- */
PAGES.pollen = {
  title: 'Pollen',
  async render(el) {
    const done = DB().pollen.done;
    el.innerHTML = phead('pollen', markTile('pollen'), 'Pollen', `Media from every AG event: the photo folder name for <b>${esc(DB().settings.photoRoot)}</b>, a checklist from shot to caption, and a caption prompt in the AG’s voice.`) + '<div id="po-body"><p class="muted">Reading the AG’s calendar…</p></div>';
    const evs = (await Graph.events('ag', addDays(today(), -30), addDays(today(), 7))).filter((e) => e.location && !VIRTUAL.test(e.location) && !INTERNAL.test(e.subject));
    const steps = [['shot', 'Photos taken'], ['picked', 'Up to 10 picked'], ['up', 'Uploaded to folder'], ['cap', 'Caption drafted'], ['comms', 'Sent to communications']];
    const past = evs.filter((e) => e.date <= today()).reverse(), next = evs.filter((e) => e.date > today());
    const open = past.filter((e) => !steps.every(([k]) => done[e.id]?.[k]));
    const noPhoto = DB().sac.members.filter((m) => m.status !== 'inactive' && m.slip?.photo === 'no');
    const row = (e) => { const d = done[e.id] || {}; const folder = `${folderDate(e.date)}; ${cleanName(e.subject)}`; return `<div class="item"><div class="body"><b>${esc(e.subject)}</b>${S(e)}<div class="meta">${esc(fmtDate(e.date))} · ${esc(e.location)}</div>
      <div class="row" style="margin:6px 0"><code class="small" style="background:var(--surface-2);padding:3px 8px;border-radius:5px">${esc(folder)}</code><button class="btn sm" data-cpf="${esc(folder)}">Copy folder name</button><button class="btn sm" data-cap="${e.id}">Caption prompt</button></div>
      <div class="row">${steps.map(([k, l]) => `<label class="check small" style="margin:0 10px 0 0"><input type="checkbox" data-po="${e.id}:${k}" ${d[k] ? 'checked' : ''}>${l}</label>`).join('')}</div></div></div>`; };
    $('#po-body', el).innerHTML = `<div class="grid3" style="margin-bottom:18px"><div class="stat ${open.length ? 'warn' : ''}"><b>${open.length}</b><span>past events with media still to finish</span></div><div class="stat"><b>${next.length}</b><span>events in the next week to shoot</span></div><div class="stat"><b>10</b><span>photos per event, at most</span></div></div>
      <div class="card"><h2>Coming up: bring the camera</h2>${next.map((e) => `<div class="item"><div class="body"><b>${esc(fmtDate(e.date))} ${esc(fmtTime(e.start))}</b> ${esc(e.subject)}${S(e)}<div class="meta">${esc(e.location)}</div></div></div>`).join('') || '<p class="muted">Nothing in the next week.</p>'}
      ${noPhoto.length ? `<div class="never" style="margin-top:12px"><b>Student Advisory Council: don’t photograph</b> ${esc(noPhoto.map((m) => m.name).join(', '))}. Their parents chose “no” on the photo release.</div>` : ''}<p class="small">The shot list is in <a href="#retinue">Retinue → Taking media of the AG</a>.</p></div>
      <div class="card"><h2>Past 30 days</h2>${past.map(row).join('') || '<p class="muted">No events.</p>'}</div>`;
    $$('[data-po]', el).forEach((c) => c.onchange = () => { const [id, k] = c.dataset.po.split(':'); (done[id] = done[id] || {})[k] = c.checked; Store.save(); });
    $$('[data-cpf]', el).forEach((b) => b.onclick = () => copyText(b.dataset.cpf));
    $$('[data-cap]', el).forEach((b) => b.onclick = () => { const e = evs.find((x) => x.id === b.dataset.cap); const c = CB().cards[e.id]; const ppl = c?.attendees ? lines(c.attendees).join('; ') : (e.attendees || []).map((a) => a.name.replace(/ \(sample\)/, '')).join(', ');
      const p = `Write an Instagram caption in ${DB().settings.agName}'s voice for @derekebrown about this event.\nEvent: ${e.subject}\nDate: ${fmtLong(e.date)}\nPlace: ${e.location}\nPeople there: ${ppl || '(add names)'}\nWhat happened: (one or two sentences)\n`;
      modal({ title: 'Caption prompt', body: `<p class="desc">Fill in what happened, then paste this into Claude (your Derek Brown caption skill picks it up).</p><textarea id="cp-t" style="min-height:220px">${esc(p)}</textarea>`, foot: '<button class="btn primary" data-c>Copy</button>' }).el.querySelector('[data-c]').onclick = (ev) => copyText(ev.target.closest('.modal').querySelector('#cp-t').value); });
  },
};
const cleanName = (s) => s.replace(/[:\/\\?*"<>|]/g, ' -').replace(/\s+-\s+-/g, ' -').replace(/\s{2,}/g, ' ').trim().slice(0, 80);
DEMOS.pollen = {
  title: 'Pollen',
  steps: () => [
    ['Every in-person event gets a folder name', 'Apis + Outlook calendar', `<p>Pollen lists the AG's in-person events and gives each one its photo folder name in your convention, ready to paste into SharePoint. It also lists council students whose parents said no to photos.</p><code>${esc(folderDate(addDays(today(), -8)))}; University of Utah debate society Q&A</code>`],
    ['A checklist from shot to caption', 'You', `<p>Tick each step (taken, picked, uploaded, captioned, sent to communications). The count at the top shows what's still open.</p>`],
    ['Captions in the AG’s voice', 'You + Claude', `<p><b>Caption prompt</b> fills in the event, date, place and attendees from Comb, ready to paste into Claude.</p>`],
    ['Later: straight into SharePoint', 'Apis + SharePoint', `<p>With SharePoint connected, Pollen can create the folder itself and show how many photos are in it, so “uploaded” ticks on its own.</p>`],
  ],
};

/* ---------- Nectar ---------- */
PAGES.nectar = {
  title: 'Nectar',
  async render(el) {
    const N = DB().nectar;
    const md = (s) => s && /^\d{2}-\d{2}$/.test(s) ? s : (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.slice(5) : '');
    const upcoming = N.contacts.map((c) => { const m = md(c.birthday); if (!m) return null; const y = new Date().getFullYear(); let d = `${y}-${m}`; if (d < today()) d = `${y + 1}-${m}`; return [c, d]; }).filter(Boolean).filter(([, d]) => daysUntil(d) <= 14).sort((a, b) => a[1].localeCompare(b[1]));
    el.innerHTML = phead('nectar', markTile('nectar'), 'Nectar', 'Keeping relationships sweet: thank-you notes to the hosts of AG events, and birthdays for the elected officials in your contacts workbook.') + '<div id="nc-body"><p class="muted">Loading…</p></div>';
    const evs = (await Graph.events('ag', addDays(today(), -21), today())).filter((e) => e.date < today() && !INTERNAL.test(e.subject) && e.location);
    $('#nc-body', el).innerHTML = `<div class="card"><h2>Thank-you notes</h2><p class="desc">Hosts of the AG’s events in the last three weeks. Draft a note, then mark it done.</p>
      ${evs.map((e) => { const host = (e.attendees || [])[0]; const k = 'ty:' + e.id; const d = N.thanks.includes(k); return `<div class="item"><div class="body"><b>${esc(e.subject)}</b>${S(e)}<div class="meta">${esc(fmtDate(e.date))}${host ? ` · host: ${esc(host.name)}` : ' · no host on the invite'}</div></div><div class="acts">${d ? '<span class="pill ok">Done</span>' : `${host?.email ? `<button class="btn sm" data-ty="${e.id}">Draft email</button>` : ''}<button class="btn sm" data-tyd="${k}">Mark done</button>`}</div></div>`; }).join('') || '<p class="muted">No events in the last three weeks.</p>'}</div>
      <div class="card"><div class="spread"><div><h2>Birthdays in the next two weeks</h2><p class="desc">From your Elected Officials Contacts workbook. Export it as CSV and import here (columns like Name, Role, District, Birthday, Spouse, Email).</p></div><div class="row"><label class="btn">Import contacts CSV<input type="file" id="nc-csv" accept=".csv" hidden></label></div></div>
      ${upcoming.map(([c, d]) => `<div class="item"><div class="body"><b>${esc(c.name.replace(' (sample)', ''))}</b>${S(c)} <span class="small muted">${esc(c.role || '')} ${esc(c.district || '')}</span><div class="meta">${esc(fmtLong(d))}${daysUntil(d) === 0 ? ' · today' : ` · in ${daysUntil(d)} days`}${c.spouse ? ` · spouse: ${esc(c.spouse)}` : ''}</div></div>${c.email ? `<button class="btn sm" data-bd="${c.id}">Draft note</button>` : ''}</div>`).join('') || '<p class="muted">No birthdays coming up.</p>'}<p class="tiny muted">${N.contacts.length} contacts loaded.</p></div>`;
    $$('[data-tyd]', el).forEach((b) => b.onclick = () => { N.thanks.push(b.dataset.tyd); Store.save(); render(); });
    $$('[data-ty]', el).forEach((b) => b.onclick = () => { const e = evs.find((x) => x.id === b.dataset.ty); const h = e.attendees[0]; Mail.send({ to: [h.email], subject: `Thank you from Attorney General ${DB().settings.agName.split(' ').at(-1)}`, body: `Dear ${h.name.replace(/ \(sample\)/, '').split(' ')[0]},\n\nThank you for hosting Attorney General ${DB().settings.agName} at ${e.subject.split(':')[0]} on ${fmtDate(e.date, { month: 'long', day: 'numeric' })}. \n\nWith appreciation,\n${DB().settings.myName}\nOffice of the Utah Attorney General` }); });
    $$('[data-bd]', el).forEach((b) => b.onclick = () => { const c = N.contacts.find((x) => x.id === b.dataset.bd); Mail.send({ to: [c.email], subject: 'Happy birthday', body: `Dear ${c.name},\n\nHappy birthday!\n\n` }); });
    $('#nc-csv', el).onchange = async (e) => { const rows = parseCSV(await e.target.files[0].text()); const col = (r, ...ks) => { for (const k of Object.keys(r)) if (ks.some((x) => k.toLowerCase().includes(x))) return r[k]; return ''; }; let n = 0;
      for (const r of rows) { const name = col(r, 'name'); if (!name) continue; let bd = col(r, 'birth'); const m = bd.match(/(\d{1,2})[\/-](\d{1,2})/); bd = /^\d{4}-\d{2}-\d{2}$/.test(bd) ? bd.slice(5) : m ? `${pad(m[1])}-${pad(m[2])}` : ''; N.contacts = N.contacts.filter((c) => c.name !== name); N.contacts.push({ id: 'c-' + uid(), name, role: col(r, 'role', 'office', 'chamber', 'title'), district: col(r, 'district'), spouse: col(r, 'spouse'), birthday: bd, email: col(r, 'email') }); n++; }
      Store.save(); toast(`Imported ${plural(n, 'contact')}`); render(); };
  },
};
DEMOS.nectar = {
  title: 'Nectar',
  steps: () => [
    ['Thank-you notes after events', 'Apis + Outlook calendar', `<p>Nectar lists the AG's events from the last three weeks with the host from the calendar invite, and drafts a thank-you email.</p>`],
    ['Birthdays from your contacts workbook', 'Apis + Excel', `<p>Import your Elected Officials Contacts workbook (or, once connected, Apis reads it from SharePoint) to see birthdays and spouse names two weeks ahead.</p>`],
  ],
};


/* ---------- Apiary: settings, connections, your data, and how to maintain Apis ---------- */
PAGES.apiary = {
  title: 'Apiary',
  render(el) {
    const st = subtabs('apiary', [['settings', 'Settings'], ['connect', 'Connections'], ['data', 'Your data'], ['maintain', 'Maintaining Apis']], 'settings');
    el.innerHTML = phead('apiary', markTile('apiary'), 'Apiary', 'Settings, connections to Microsoft 365 and Google Maps, your data, and how the next aide-de-camp keeps Apis running.') + st.html + '<div id="ap-body"></div>';
    APP[st.cur]($('#ap-body', el));
  },
};
const APP = {};
APP.settings = (el) => {
  const s = DB().settings;
  const G = [['You', [['myName', 'Your name'], ['myEmail', 'Your work email']]], ['The Attorney General', [['agName', 'Attorney General'], ['agCalendar', 'The AG’s calendar in your Outlook (name as shared)']]],
    ['Swarm', [['homeLabel', 'Mileage log: what to write for the AG’s house'], ['mileageWorkbook', 'Mileage workbook name'], ['mileageSheetPattern', 'Sheet name ({Month} = December, {MM} = 12, {YYYY} = 2026)'], ['mileageColumns', 'Columns in the log, in order'], ['mapsEmbedKey', 'Google Maps Embed key (optional; see Swarm → Places & maps)']]],
    ['Teneral', [['sacName', 'Council name'], ['permissionEmail', 'Where parents send signed permission forms'], ['publicFormUrl', 'Public application form link (once it’s on the public site)']]],
    ['Comb and Pollen', [['requestFormUrl', 'Public request form link (once it’s on the public site)'], ['photoRoot', 'Photo folder location']]],
    ['Refreshment approvals', [['eaName', 'Executive assistant who approves purchase-card use'], ['eaEmail', 'Their email'], ['cardHolder', 'Cardholder']]]];
  el.innerHTML = `<div class="grid2">${G.map(([h, F]) => `<div class="card"><h2>${esc(h)}</h2>${F.map(([k, l]) => `<div class="field"><label for="st-${k}">${l}</label><input id="st-${k}" value="${esc(s[k] || '')}"></div>`).join('')}${h === 'Teneral' ? `<div class="field"><label for="st-sig">Email signature for council emails</label><textarea id="st-sig">${esc(s.sacSignature)}</textarea></div>` : ''}</div>`).join('')}</div><p class="tiny muted">Changes save as you leave each box.</p>`;
  for (const [, F] of G) for (const [k] of F) $('#st-' + k, el).onchange = (e) => { s[k] = e.target.value.trim(); Store.save(); toast('Saved'); };
  $('#st-sig', el).onchange = (e) => { s.sacSignature = e.target.value; Store.save(); toast('Saved'); };
};
APP.connect = (el) => {
  el.innerHTML = `<div class="grid2"><div class="card"><h2>Microsoft 365</h2><p><span class="pill ${Graph.connected ? 'ok' : 'gold'}">${Graph.connected ? 'Connected' : 'Not connected: demo mode'}</span></p>
      <p class="small">Apis is built so the office’s IT team can switch on Microsoft Graph without changing the site. Once they register the app and add the settings to Cloudflare, these turn on:</p>
      <div class="tablewrap"><table class="t"><thead><tr><th>Feature</th><th>Uses</th></tr></thead><tbody>
      ${[['Teneral: legacy project proposals from your inbox', 'Mail.Read'], ['All emails sent from your mailbox', 'Mail.Send'], ['Comb, Swarm, Pollen, Teneral meetings', 'Calendars.Read (yours and the AG’s shared calendar)'], ['New events made in Apis, sent to Outlook', 'Calendars.ReadWrite'], ['Swarm into the mileage workbook', 'Files.ReadWrite / Sites.ReadWrite (SharePoint Excel)'], ['Proposal attachments (Word, PDF)', 'Mail.Read attachments'], ['Sign in on the intranet', 'Microsoft Entra ID single sign-on']].map(([a, b]) => `<tr><td>${a}</td><td class="small">${b}</td></tr>`).join('')}</tbody></table></div>
      <p class="small">The step-by-step for IT is in <code>docs/IT-HANDOFF.md</code> (also a Word file) in the repository.</p></div>
    <div><div class="card"><h2>Google Maps</h2><p><span class="pill ${Maps.on ? 'ok' : 'gold'}">${Maps.on ? 'Connected' : 'Not connected: Swarm estimates miles'}</span></p><p class="small">Real driving miles need a Google Maps key stored as a Cloudflare secret (<code>GOOGLE_MAPS_KEY</code>) and the small backend file <code>functions/api/maps/miles.js</code>. A map on each day needs a second, restricted key pasted in Settings. Full steps: <a href="#swarm-places">Swarm → Places &amp; maps</a>.</p></div>
    <div class="card"><h2>Public forms</h2><p class="small">Three pages are made to sit on the public website (embed codes are in Teneral and Comb):</p><ul class="small"><li><a href="${esc(publicUrl('apply.html').href)}" target="_blank" rel="noopener">apply.html</a>: Student Advisory Council application</li><li><a href="${esc(publicUrl('permission.html').href)}" target="_blank" rel="noopener">permission.html</a>: parent permission form with online signatures</li><li><a href="${esc(publicUrl('request.html').href)}" target="_blank" rel="noopener">request.html</a>: requests for the Attorney General, which feed Comb</li></ul><p class="small">${Graph.info && Graph.info.backend ? 'Anything sent from them lands in Apis: applications and permission forms in Teneral, event requests in Comb.' : 'Until the database is connected, each one saves only in the browser it’s filled in on. Once it is, submissions from anyone land in Apis: applications and permission forms in Teneral, event requests in Comb.'}</p></div></div></div>`;
};
APP.data = (el) => {
  el.innerHTML = `<div class="card"><h2>Your data</h2><p class="desc">${Store.shared ? 'Everything you enter (roster, roll, cards, events, agendas, parking, the vehicle, settings) is saved in the office’s database, so it’s the same on every computer and ready for the next aide. Nothing is kept in this browser. Export a backup before big changes.' : 'Everything you enter (roster, roll, cards, events, agendas, parking, the vehicle, how-to edits, settings) is saved in this browser only, without encryption, so keep passwords and codes out of it. Export a backup before clearing your browser, switching computers, or handing Apis to the next aide. Once IT connects the database (docs/IT-HANDOFF.md), it’s saved there instead.'}</p>
    <div class="row"><button class="btn primary" id="dt-exp">Export backup</button><label class="btn">Import backup<input type="file" id="dt-imp" accept=".json" hidden></label><button class="btn danger" id="dt-reset">Reset everything</button></div></div>
    <div class="card"><div class="spread"><div><h2>Sample data</h2><p class="desc" style="margin:0">Fills every tab at once with a made-up council, calendar, vehicle, requests and contacts, each labeled <span class="smp">sample</span>, so you can try everything. Turning it off removes all of it and keeps your own entries. The same switch is at the top right of every page.</p></div><button class="btn ${DB().sampleMode ? '' : 'primary'}" id="dt-sample">${DB().sampleMode ? 'Turn sample data off' : 'Turn sample data on'}</button></div></div>`;
  $('#dt-exp', el).onclick = () => download(`apis-backup-${today()}.json`, JSON.stringify(DB(), null, 1), 'application/json');
  $('#dt-imp', el).onchange = async (e) => { try { Store.take(JSON.parse(await e.target.files[0].text())); Store.save(); toast('Backup imported'); render(); } catch { toast('That file isn’t an Apis backup'); } };
  $('#dt-sample', el).onclick = () => setSampleMode(!DB().sampleMode);
  $('#dt-reset', el).onclick = async () => { if (await confirmBox(`Erase everything Apis has saved${Store.shared ? ' for everyone' : ' in this browser'}? This can’t be undone unless you exported a backup. (Sample data comes back on afterward; switch it off at the top right.)`, 'Erase everything')) { Store.reset(); render(); } };
};

/* The handbook for whoever looks after Apis next. Keep it in plain language. */
const MAINTAIN = [
  ['start', 'Start here', `<p>Apis is a plain website: a few HTML pages, one stylesheet and some JavaScript files. There’s nothing to install. A small database holds what you type in once IT connects it; until then it stays in your browser. The code lives in a <b>GitHub repository</b>; <b>Cloudflare Pages</b> publishes it at <b>apis-ag.pages.dev</b>. Every change you save in GitHub goes live by itself in about a minute.</p>
    <div class="tip">Two kinds of change: <b>things you type into Apis</b> (roster, roll, cards, parking, vehicle details, the How-to sections in Swarm, Settings) are saved as you type and need no code at all. <b>Things built into the site</b> (guide text, form questions, tab names, colors) are edited in GitHub.</div>`],
  ['access', 'Get access on day one', `<ol><li>Ask the previous aide (or whoever owns it) to add your GitHub account to the Apis repository with write access, or to transfer ownership.</li><li>Ask for access to the Cloudflare account that hosts the site (Workers &amp; Pages → the Apis project).</li><li>Get the previous aide's backup file (Apiary → Your data → Export backup) and import it on your computer. That brings over the roster, roll, parking, the vehicle and every setting.</li><li>In Apiary → Settings, change the name, email and council signature to yours.</li><li>Change where parents send permission forms: in Settings, and in <code>js/permission.js</code> (<code>email:</code>) since the public form reads it from there.</li></ol>`],
  ['edit', 'Make a change in GitHub (no tools needed)', `<ol><li>Open the repository on github.com and click the file you want (the table below says which).</li><li>Click the pencil icon (“Edit this file”).</li><li>Change the text. Keep the quote marks, commas and brackets around it exactly as they were: they hold the code together.</li><li>Click <b>Commit changes</b>, write a short note like “Update go-bag list”, and commit to the main branch.</li><li>Wait about a minute, then reload apis-ag.pages.dev (hold Shift while reloading). If something breaks, open the file’s <b>History</b> in GitHub and revert your commit; the old version goes live again.</li></ol>
    <div class="tip">For anything bigger, safer: edit on a new branch instead of main. Cloudflare builds a preview link for that branch so you can check it before merging.</div>`],
  ['where', 'Which file controls what', `<div class="tablewrap"><table class="t"><thead><tr><th>To change…</th><th>Edit this</th><th>Look for</th></tr></thead><tbody>
    ${[['The aide guide in Retinue', 'js/retinue.js', 'RET_SECTIONS (each section is a title and its HTML text)'], ['Go-bag and before-event checklists', 'js/retinue.js', 'GOBAG, EVENTCHECK'], ['Questions on the council application', 'js/form.js', 'FORM_FIELDS (one line per question)'], ['Questions on the event request form', 'js/request-form.js', 'REQ_FIELDS (keep the ids Comb uses)'], ['The permission form (each year)', 'forms/parent-permission-2026.pdf and js/permission.js', 'Replace the PDF; update year, pdf, email, and the positions in at: if the layout changed'], ['The permission page’s wording', 'permission.html', 'The paragraphs inside the form must match the PDF'], ['Swarm’s How-to defaults', 'js/swarm.js', 'HOWTO and FLEET (phone numbers). Or just use Edit in Swarm'], ['Which county a city or school district is in', 'js/counties.js', 'COUNTY_CITIES and COUNTY_DISTRICTS. Or set one member’s county in their profile'], ['Places Swarm knows', 'js/data.js', 'PLACES. Or add them in Swarm → Places & maps'], ['Comb card fields and the brief layout', 'js/comb.js', 'B_FIELDS, cardHTML, briefHTML'], ['Tab names and their order', 'js/core.js', 'ORDER, and title: in each page file'], ['Colors and fonts', 'css/apis.css', ':root at the top'], ['The logo and page icons', 'js/brand.js, brand/*.svg', 'LOGO.apis and ICON_PATHS'], ['Sample data (the site-wide switch)', 'js/data.js', 'sampleCalendar, sampleSac, sampleSwarm…, loadSamples, clearSamples'], ['New events, agendas and the refreshment report', 'js/events.js', 'newEvent, AGENDA_TEMPLATES, openReport'], ['The history of the role', 'js/retinue.js', 'RET_SECTIONS → history'], ['Search engines and link previews', 'index.html (and the other pages), robots.txt, _headers', 'meta robots, og:image; brand/og.png is the preview picture'], ['Google driving miles', 'functions/api/maps/miles.js', 'Needs the GOOGLE_MAPS_KEY secret in Cloudflare']].map(([a, b, c]) => `<tr><td>${a}</td><td><code>${b}</code></td><td class="small">${c}</td></tr>`).join('')}</tbody></table></div>`],
  ['yearly', 'Every year', `<ul><li><b>August:</b> open applications (Teneral → Applications → Copy link; check the public site still embeds it). Update the dates in the recruiting email (Teneral → School outreach).</li><li><b>New permission form:</b> replace the PDF in <code>forms/</code>, update <code>js/permission.js</code>, then sign a test form yourself and open the PDF to check the names and signatures land on the lines.</li><li><b>September:</b> archive last year: export a backup, then mark graduated members inactive (or remove sample data and start fresh). The Roll tab starts a new school year by itself.</li><li><b>Vehicle:</b> confirm the State Fleet numbers in Swarm → How to, and update the registration date.</li><li><b>Fleet and Microsoft access:</b> make sure the next aide is added before you leave.</li></ul>`],
  ['claude', 'Getting help from Claude', `<p>You can hand Claude the change instead of editing code: open the Apis artifact (or upload the repository’s files) and describe what you want in plain words, for example “Add a Spanish version of the permission page” or “Add a column for T-shirt size to the roster.” Ask for the changed files back, then commit them in GitHub (Add file → Upload files replaces files with the same name).</p>`],
  ['careful', 'Be careful with', `<ul><li><b>Real names and schedules go in Apis, never in the code.</b> Until Apis is behind the office sign-in, anyone with the link can read the files. Briefs you import and everything you type stay in your browser.</li><li><b>Never put keys or passwords in a file.</b> Secrets (Microsoft, Google) go in Cloudflare’s Variables and Secrets, where the backend reads them.</li><li><b>Back up before big changes</b> (Apiary → Your data), and before clearing your browser.</li><li><b>The Google Maps Embed key</b> is the one key that is visible in the page; keep it restricted to the Embed API and your site address.</li></ul>`],
];
APP.maintain = (el) => {
  el.innerHTML = `<div class="guide"><nav class="toc" aria-label="Sections">${MAINTAIN.map(([k, t]) => `<a href="#apiary-maintain" data-jump="${k}">${esc(t)}</a>`).join('')}</nav><div>${MAINTAIN.map(([k, t, h]) => `<section class="card gsec" id="m-${k}"><h2>${esc(t)}</h2>${h}</section>`).join('')}<button class="btn" onclick="window.print()">Print this handbook</button></div></div>`;
  $$('[data-jump]', el).forEach((a) => a.onclick = (e) => { e.preventDefault(); $('#m-' + a.dataset.jump).scrollIntoView({ behavior: 'smooth' }); });
};
DEMOS.apiary = {
  title: 'Apiary',
  steps: () => [
    ['Before Microsoft 365 is connected', 'Apis', `<p>Without the Microsoft connection, every email opens as an Outlook draft for you to send, and new events open in Outlook ready to save. The <b>Sample data</b> switch (top right) fills every tab with a labeled sample calendar, inbox and council so you can try everything.</p>`],
    ['IT switches on Microsoft Graph', 'Office IT', `<p>IT registers Apis in Microsoft Entra ID, grants the permissions listed under Connections, and adds the settings in Cloudflare. The banner turns green and the same buttons start reading your real calendar and inbox and sending from your mailbox.</p>`],
    ['A handbook for the next aide', 'You', `<p><b>Maintaining Apis</b> explains where the code lives, how to make a change in GitHub without any tools, which file controls what, and what to do every year.</p>`],
    ['Then it moves to the intranet', 'Office IT', `<p>The site is plain files plus a small backend, so it can sit behind the office’s single sign-on on Cloudflare or be copied onto the intranet server.</p>`],
  ],
};
