/* Pollen (media from AG events), Nectar (relationships: thank-yous, follow-ups, birthdays), Apiary (settings). */
'use strict';

/* ---------- Pollen ---------- */
PAGES.pollen = {
  title: 'Pollen',
  async render(el) {
    const done = DB().pollen.done;
    el.innerHTML = phead('pollen', `<span class="mark navyback" style="display:inline-flex;color:#e9d8a6;padding:12px">${ICON.pollen.replace(/20/g, '32')}</span>`, 'Pollen', `Media from every AG event: the photo folder name for <b>${esc(DB().settings.photoRoot)}</b>, a checklist from shot to caption, and a caption prompt in the AG’s voice.`) + '<div id="po-body"><p class="muted">Reading the AG’s calendar…</p></div>';
    const evs = (await Graph.events('ag', addDays(today(), -30), addDays(today(), 7))).filter((e) => e.location && !VIRTUAL.test(e.location) && !INTERNAL.test(e.subject));
    const steps = [['shot', 'Photos taken'], ['picked', 'Up to 10 picked'], ['up', 'Uploaded to folder'], ['cap', 'Caption drafted'], ['comms', 'Sent to communications']];
    const past = evs.filter((e) => e.date <= today()).reverse(), next = evs.filter((e) => e.date > today());
    const open = past.filter((e) => !steps.every(([k]) => done[e.id]?.[k]));
    const row = (e) => { const d = done[e.id] || {}; const folder = `${folderDate(e.date)}; ${cleanName(e.subject)}`; return `<div class="item"><div class="body"><b>${esc(e.subject)}</b><div class="meta">${esc(fmtDate(e.date))} · ${esc(e.location)}${e.sample ? ' · sample event' : ''}</div>
      <div class="row" style="margin:6px 0"><code class="small" style="background:var(--surface-2);padding:3px 8px;border-radius:5px">${esc(folder)}</code><button class="btn sm" data-cpf="${esc(folder)}">Copy folder name</button><button class="btn sm" data-cap="${e.id}">Caption prompt</button></div>
      <div class="row">${steps.map(([k, l]) => `<label class="check small" style="margin:0 10px 0 0"><input type="checkbox" data-po="${e.id}:${k}" ${d[k] ? 'checked' : ''}>${l}</label>`).join('')}</div></div></div>`; };
    $('#po-body', el).innerHTML = `<div class="grid3" style="margin-bottom:18px"><div class="stat ${open.length ? 'warn' : ''}"><b>${open.length}</b><span>past events with media still to finish</span></div><div class="stat"><b>${next.length}</b><span>events in the next week to shoot</span></div><div class="stat"><b>10</b><span>photos per event, at most</span></div></div>
      <div class="card"><h2>Coming up: bring the camera</h2>${next.map((e) => `<div class="item"><div class="body"><b>${esc(fmtDate(e.date))} ${esc(fmtTime(e.start))}</b> ${esc(e.subject)}<div class="meta">${esc(e.location)}</div></div></div>`).join('') || '<p class="muted">Nothing in the next week.</p>'}<p class="small">The shot list is in <a href="#retinue">Retinue → Taking media of the AG</a>.</p></div>
      <div class="card"><h2>Past 30 days</h2>${past.map(row).join('') || '<p class="muted">No events.</p>'}</div>`;
    $$('[data-po]', el).forEach((c) => c.onchange = () => { const [id, k] = c.dataset.po.split(':'); (done[id] = done[id] || {})[k] = c.checked; Store.save(); });
    $$('[data-cpf]', el).forEach((b) => b.onclick = () => copyText(b.dataset.cpf));
    $$('[data-cap]', el).forEach((b) => b.onclick = () => { const e = evs.find((x) => x.id === b.dataset.cap); const c = CB().cards[e.id]; const ppl = (c?.attendees || e.attendees || []).map((a) => a.name.replace(/ \(sample\)/, '')).join(', ');
      const p = `Write an Instagram caption in ${DB().settings.agName}'s voice for @derekebrown about this event.\nEvent: ${e.subject}\nDate: ${fmtLong(e.date)}\nPlace: ${e.location}\nPeople there: ${ppl || '(add names)'}\nWhat happened: (one or two sentences)\n`;
      modal({ title: 'Caption prompt', body: `<p class="desc">Fill in what happened, then paste this into Claude (your Derek Brown caption skill picks it up).</p><textarea id="cp-t" style="min-height:220px">${esc(p)}</textarea>`, foot: '<button class="btn primary" data-c>Copy</button>' }).el.querySelector('[data-c]').onclick = (ev) => copyText(ev.target.closest('.modal').querySelector('#cp-t').value); });
  },
};
const cleanName = (s) => s.replace(/[:\/\\?*"<>|]/g, ' -').replace(/\s+-\s+-/g, ' -').replace(/\s{2,}/g, ' ').trim().slice(0, 80);
DEMOS.pollen = {
  title: 'Pollen',
  steps: () => [
    ['Every in-person event gets a folder name', 'Apis + Outlook calendar', `<p>Pollen lists the AG's in-person events and gives each one its photo folder name in your convention, ready to paste into SharePoint.</p><code>${esc(folderDate(addDays(today(), -8)))}; University of Utah debate society Q&A</code>`],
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
    el.innerHTML = phead('nectar', `<span class="mark navyback" style="display:inline-flex;color:#e9d8a6;padding:12px">${ICON.nectar.replace(/20/g, '32')}</span>`, 'Nectar', 'Keeping relationships sweet: thank-you notes after AG events, follow-ups the AG promised, and birthdays for the elected officials in your contacts workbook.') + '<div id="nc-body"><p class="muted">Loading…</p></div>';
    const evs = (await Graph.events('ag', addDays(today(), -21), today())).filter((e) => e.date < today() && !INTERNAL.test(e.subject) && e.location);
    $('#nc-body', el).innerHTML = `<div class="grid2"><div class="card"><h2>Thank-you notes</h2><p class="desc">Hosts of the AG’s events in the last three weeks. Draft a note, then mark it done.</p>
      ${evs.map((e) => { const c = CB().cards[e.id]; const host = (c?.attendees || e.attendees || [])[0]; const k = 'ty:' + e.id; const d = N.thanks.includes(k); return `<div class="item"><div class="body"><b>${esc(e.subject)}</b><div class="meta">${esc(fmtDate(e.date))}${host ? ` · host: ${esc(host.name)}` : ' · add the host on the Comb card'}</div></div><div class="acts">${d ? '<span class="pill ok">Done</span>' : `${host?.email ? `<button class="btn sm" data-ty="${e.id}">Draft email</button>` : ''}<button class="btn sm" data-tyd="${k}">Mark done</button>`}</div></div>`; }).join('') || '<p class="muted">No events in the last three weeks.</p>'}</div>
      <div class="card"><h2>Follow-ups the AG promised</h2><p class="desc">“My office will send you that.” Write them down at the event; clear them here.</p>
      <div class="row"><input id="fu-t" placeholder="Who, what, by when"><button class="btn primary" id="fu-add">Add</button></div>
      ${(N.follow || []).map((f, i) => `<div class="item"><div class="body ${f.done ? 'muted' : ''}" style="${f.done ? 'text-decoration:line-through' : ''}">${esc(f.t)}<div class="meta">added ${esc(fmtDate(f.d))}</div></div><button class="btn sm" data-fu="${i}">${f.done ? 'Undo' : 'Done'}</button></div>`).join('') || '<p class="small muted" style="margin-top:10px">Nothing open.</p>'}</div></div>
      <div class="card"><div class="spread"><div><h2>Birthdays in the next two weeks</h2><p class="desc">From your Elected Officials Contacts workbook. Export it as CSV and import here (columns like Name, Role, District, Birthday, Spouse, Email).</p></div><div class="row"><label class="btn">Import contacts CSV<input type="file" id="nc-csv" accept=".csv" hidden></label></div></div>
      ${upcoming.map(([c, d]) => `<div class="item"><div class="body"><b>${esc(c.name)}</b> <span class="small muted">${esc(c.role || '')} ${esc(c.district || '')}</span><div class="meta">${esc(fmtLong(d))}${daysUntil(d) === 0 ? ' · today' : ` · in ${daysUntil(d)} days`}${c.spouse ? ` · spouse: ${esc(c.spouse)}` : ''}</div></div>${c.email ? `<button class="btn sm" data-bd="${c.id}">Draft note</button>` : ''}</div>`).join('') || '<p class="muted">No birthdays coming up.</p>'}<p class="tiny muted">${N.contacts.length} contacts loaded.</p></div>`;
    $$('[data-tyd]', el).forEach((b) => b.onclick = () => { N.thanks.push(b.dataset.tyd); Store.save(); render(); });
    $$('[data-ty]', el).forEach((b) => b.onclick = () => { const e = evs.find((x) => x.id === b.dataset.ty); const h = (CB().cards[e.id]?.attendees || e.attendees)[0]; Mail.send({ to: [h.email], subject: `Thank you from Attorney General ${DB().settings.agName.split(' ').at(-1)}`, body: `Dear ${h.name.replace(/ \(sample\)/, '').split(' ')[0]},\n\nThank you for hosting Attorney General ${DB().settings.agName} at ${e.subject.split(':')[0]} on ${fmtDate(e.date, { month: 'long', day: 'numeric' })}. \n\nWith appreciation,\n${DB().settings.myName}\nOffice of the Utah Attorney General` }); });
    $('#fu-add', el).onclick = () => { const t = $('#fu-t', el).value.trim(); if (!t) return; (N.follow = N.follow || []).unshift({ t, d: today(), done: false }); Store.save(); render(); };
    $$('[data-fu]', el).forEach((b) => b.onclick = () => { N.follow[b.dataset.fu].done = !N.follow[b.dataset.fu].done; Store.save(); render(); });
    $$('[data-bd]', el).forEach((b) => b.onclick = () => { const c = N.contacts.find((x) => x.id === b.dataset.bd); Mail.send({ to: [c.email], subject: 'Happy birthday', body: `Dear ${c.name},\n\nHappy birthday!\n\n` }); });
    $('#nc-csv', el).onchange = async (e) => { const rows = parseCSV(await e.target.files[0].text()); const col = (r, ...ks) => { for (const k of Object.keys(r)) if (ks.some((x) => k.toLowerCase().includes(x))) return r[k]; return ''; }; let n = 0;
      for (const r of rows) { const name = col(r, 'name'); if (!name) continue; let bd = col(r, 'birth'); const m = bd.match(/(\d{1,2})[\/-](\d{1,2})/); bd = /^\d{4}-\d{2}-\d{2}$/.test(bd) ? bd.slice(5) : m ? `${pad(m[1])}-${pad(m[2])}` : ''; N.contacts = N.contacts.filter((c) => c.name !== name); N.contacts.push({ id: 'c-' + uid(), name, role: col(r, 'role', 'office', 'chamber', 'title'), district: col(r, 'district'), spouse: col(r, 'spouse'), birthday: bd, email: col(r, 'email') }); n++; }
      Store.save(); toast(`Imported ${plural(n, 'contact')}`); render(); };
  },
};
DEMOS.nectar = {
  title: 'Nectar',
  load() { DB().nectar.contacts = sampleContacts(); },
  steps: () => [
    ['Thank-you notes after events', 'Apis + Outlook calendar', `<p>Nectar lists the AG's events from the last three weeks with the host from the Comb card, and drafts a thank-you email.</p>`],
    ['Promises kept', 'You', `<p>Every “my office will follow up” you wrote down as bodyman lands here until it's done.</p>`],
    ['Birthdays from your contacts workbook', 'Apis + Excel', `<p>Import your Elected Officials Contacts workbook (or, once connected, Apis reads it from SharePoint) to see birthdays and spouse names two weeks ahead.</p>`],
  ],
};

/* ---------- Apiary (settings and connections) ---------- */
PAGES.apiary = {
  title: 'Apiary',
  render(el) {
    const s = DB().settings;
    const F = [['myName', 'Your name'], ['myEmail', 'Your work email'], ['agName', 'Attorney General'], ['agCalendar', 'The AG’s calendar in your Outlook (name as shared)'], ['homeLabel', 'Mileage log: what to write for the AG’s house'], ['mileageWorkbook', 'Mileage workbook name'], ['mileageSheetPattern', 'Sheet name ({Month} = December)'], ['mileageColumns', 'Columns in the log, in order'], ['photoRoot', 'Photo folder location'], ['sacName', 'Council name'], ['sacShort', 'Council short name'], ['publicFormUrl', 'Public application form link (once it’s on the public site)'], ['permissionFormUrl', 'Parent permission form link (blank form for parents to download)']];
    el.innerHTML = phead('apiary', `<span class="mark navyback" style="display:inline-flex;color:#e9d8a6;padding:12px">${ICON.apiary.replace(/20/g, '32')}</span>`, 'Apiary', 'Settings, connections to Microsoft 365, and your data.') + `
    <div class="grid2"><div class="card"><h2>Settings</h2>${F.map(([k, l]) => `<div class="field"><label for="st-${k}">${l}</label><input id="st-${k}" value="${esc(s[k] || '')}"></div>`).join('')}<div class="field"><label for="st-sig">Email signature for council emails</label><textarea id="st-sig">${esc(s.sacSignature)}</textarea></div></div>
    <div><div class="card"><h2>Microsoft 365 connection</h2><p><span class="pill ${Graph.connected ? 'ok' : 'gold'}">${Graph.connected ? 'Connected' : 'Not connected: demo mode'}</span></p>
      <p class="small">Apis is built so the office’s IT team can switch on Microsoft Graph without changing the site. Once they register the app and add the settings to Cloudflare, these turn on:</p>
      <div class="tablewrap"><table class="t"><thead><tr><th>Feature</th><th>Uses</th></tr></thead><tbody>
      ${[['Teneral: excusals and legacy projects', 'Mail.Read'], ['All emails sent from your mailbox', 'Mail.Send'], ['Comb, Swarm, Pollen, Teneral meetings', 'Calendars.Read (yours and the AG’s shared calendar)'], ['Swarm into the mileage workbook', 'Files.ReadWrite / Sites.ReadWrite (SharePoint Excel)'], ['Proposal attachments (Word, PDF)', 'Mail.Read attachments'], ['Sign in on the intranet', 'Microsoft Entra ID single sign-on']].map(([a, b]) => `<tr><td>${a}</td><td class="small">${b}</td></tr>`).join('')}</tbody></table></div>
      <p class="small">The step-by-step for IT is in <code>docs/INTEGRATIONS.md</code> in the repository.</p></div>
    <div class="card"><h2>Your data</h2><p class="desc">Right now everything is saved in this browser. Export a backup before clearing your browser or switching computers; when Apis moves to the intranet, the backend stores it instead.</p>
      <div class="row"><button class="btn" id="dt-exp">Export backup</button><label class="btn">Import backup<input type="file" id="dt-imp" accept=".json" hidden></label><button class="btn danger" id="dt-sample">Remove sample data</button><button class="btn danger" id="dt-reset">Reset everything</button></div></div></div></div>`;
    for (const [k] of F) $('#st-' + k, el).onchange = (e) => { s[k] = e.target.value.trim(); Store.save(); toast('Saved'); };
    $('#st-sig', el).onchange = (e) => { s.sacSignature = e.target.value; Store.save(); toast('Saved'); };
    $('#dt-exp', el).onclick = () => download(`apis-backup-${today()}.json`, JSON.stringify(DB(), null, 1), 'application/json');
    $('#dt-imp', el).onchange = async (e) => { try { Store.data = Object.assign(clone(DEFAULTS), JSON.parse(await e.target.files[0].text())); Store.save(); toast('Backup imported'); render(); } catch { toast('That file isn’t an Apis backup'); } };
    $('#dt-sample', el).onclick = async () => { if (!(await confirmBox('Remove all sample students, applications, schools, vehicles and contacts? Your own entries stay.', 'Remove sample data'))) return; const d = DB(); const keep = (a) => a.filter((x) => !x.sample); d.sac.members = keep(d.sac.members); d.sac.applications = keep(d.sac.applications); d.sac.schools = keep(d.sac.schools); d.sac.excusals = keep(d.sac.excusals); d.sac.projects = keep(d.sac.projects); d.swarm.vehicles = keep(d.swarm.vehicles); d.swarm.service = keep(d.swarm.service); d.nectar.contacts = keep(d.nectar.contacts); d.sample = {}; Store.save(); render(); };
    $('#dt-reset', el).onclick = async () => { if (await confirmBox('Erase everything Apis has saved in this browser? This can’t be undone unless you exported a backup.', 'Erase everything')) { Store.reset(); render(); } };
  },
};
DEMOS.apiary = {
  title: 'Apiary',
  steps: () => [
    ['Demo mode today', 'Apis', `<p>Without the Microsoft connection, Apis uses a sample calendar and inbox, and every email opens as an Outlook draft for you to send.</p>`],
    ['IT switches on Microsoft Graph', 'Office IT', `<p>IT registers Apis in Microsoft Entra ID, grants the permissions listed here, and adds four settings in Cloudflare. The banner turns green and the same buttons start reading your real calendar and inbox and sending from your mailbox.</p>`],
    ['Then it moves to the intranet', 'Office IT', `<p>The site is plain files plus a small backend, so it can sit behind the office’s single sign-on on Cloudflare or be copied onto the intranet server.</p>`],
  ],
};
