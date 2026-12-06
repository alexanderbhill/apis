/* Comb: one briefing card per AG event: who's attending (with bios), talking points, logistics and timing.
   Built from the AG's Outlook calendar, edited here, and sent as one email for the week. */
'use strict';
const CB = () => DB().comb;
const addMin = (t, n) => { let [h, m] = t.split(':').map(Number); m += n; h += Math.floor(m / 60); m = ((m % 60) + 60) % 60; return `${pad(((h % 24) + 24) % 24)}:${pad(m)}`; };
const INTERNAL = /(senior staff|staff meeting|1:1|one on one|check-in|hold|block|flight)/i;
function starterPoints(ev) {
  const s = `${ev.subject} ${ev.body}`.toLowerCase(); const pts = [];
  pts.push(`Thank the host${ev.attendees?.[0] ? ` (${ev.attendees[0].name.replace(/ \(sample\)/, '')})` : ''} and the group by name.`);
  if (/scam|fraud|seniors|consumer/.test(s)) pts.push('Main message on protecting Utahns from scams: add the office’s latest action and one tip the audience can use today.');
  if (/fentanyl|drug|opioid/.test(s)) pts.push('Main message on drug enforcement and prevention: add the latest case or partnership to mention.');
  if (/student|university|school|law school|forum|lecture|debate|civics/.test(s)) pts.push('What a state attorney general does, in one minute; invite students to the Student Advisory Council or internships.');
  if (/media|interview|press/.test(s)) pts.push('Three key messages and the one line the AG wants quoted.');
  if (/privacy|data|ai\b|tech/.test(s)) pts.push('Main message on privacy and technology enforcement: add the current action to cite.');
  pts.push('Likely questions and the short answer to each.');
  pts.push('The ask or follow-up: what the AG wants this audience to do next.');
  return pts;
}
async function weekCards(mon) {
  const evs = await Graph.events('ag', mon, addDays(mon, 6));
  const ppl = CB().people;
  const out = [];
  const byDay = {};
  for (const e of evs) (byDay[e.date] = byDay[e.date] || []).push(e);
  for (const e of evs) {
    const saved = CB().cards[e.id] || {};
    const dayEvs = byDay[e.date].filter((x) => x.start < e.start && x.location && !VIRTUAL.test(x.location));
    const prevPlace = dayEvs.length ? (resolvePlace(dayEvs.at(-1).location) || dayEvs.at(-1).location) : HOME;
    const here = e.location && !VIRTUAL.test(e.location) ? (resolvePlace(e.location) || e.location) : null;
    const mi = here ? miles(prevPlace, here).mi : null;
    const drive = mi != null ? Math.max(10, Math.ceil(mi / 45 * 60 / 5) * 5) : null;
    const arrive = addMin(e.start, -10);
    out.push({
      ev: e,
      include: saved.include ?? !INTERNAL.test(e.subject),
      attendees: saved.attendees || (e.attendees || []).map((a) => ({ name: a.name, email: a.email, title: ppl[a.name]?.title || '', bio: ppl[a.name]?.bio || '' })),
      points: saved.points || starterPoints(e),
      logistics: Object.assign({ arrive, drive: here ? (drive ? `${drive} min from ${prevPlace === HOME ? DB().settings.homeLabel : shortLoc(prevPlace, prevPlace)}${mi ? ` (${mi} mi)` : ''}` : 'Add drive time') : 'No travel (virtual)', leave: here && drive ? addMin(arrive, -drive) : '', parking: '', entrance: '', contact: '', dress: /dinner|gala/i.test(e.subject) ? 'Business attire' : '', press: /media|press|interview/i.test(e.subject) ? 'Yes' : '', format: '', notes: e.body || '' }, saved.logistics || {}),
      edited: !!saved.points,
    });
  }
  return out;
}
const L_FIELDS = [['arrive', 'Arrive by'], ['leave', 'Leave by'], ['drive', 'Drive'], ['parking', 'Parking'], ['entrance', 'Entrance / where to go'], ['contact', 'Day-of contact'], ['format', 'Format and the AG’s role'], ['dress', 'Dress'], ['press', 'Press expected'], ['notes', 'Notes']];
function cardHTML(c, edit = true) {
  const e = c.ev, L = c.logistics;
  return `<div class="bcard" ${c.include ? '' : 'style="opacity:.6"'}><div class="bh"><span class="time">${esc(fmtDate(e.date))} · ${esc(fmtTime(e.start))}–${esc(fmtTime(e.end))}</span><h3>${esc(e.subject)}</h3><span style="margin-left:auto" class="small">${esc(e.location || '')}</span>
    ${edit ? `<span class="row"><button class="btn sm gold" data-ced="${e.id}">Edit</button><label class="small" style="color:#fff;display:flex;gap:6px;align-items:center"><input type="checkbox" data-inc="${e.id}" ${c.include ? 'checked' : ''}> In the weekly email</label></span>` : ''}</div>
    <div class="bb"><div><h4>Who’s attending</h4>${c.attendees.length ? c.attendees.map((a) => `<div class="person"><b>${esc(a.name)}</b>${a.title ? `, ${esc(a.title)}` : ''}${a.bio ? `<div class="bio">${esc(a.bio)}</div>` : ''}</div>`).join('') : '<p class="small muted">No attendees listed. Add the host and anyone the AG should know.</p>'}</div>
    <div><h4>Talking points</h4><ul>${c.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${!c.edited && edit ? '<p class="tiny muted">Starter points. Edit to make them specific.</p>' : ''}</div>
    <div><h4>Logistics and timing</h4>${L_FIELDS.filter(([k]) => L[k]).map(([k, l]) => `<div class="small"><b>${l}:</b> ${esc(k === 'arrive' || k === 'leave' ? fmtTime(L[k]) : L[k])}</div>`).join('')}</div></div></div>`;
}
function weekEmailHTML(cards, mon) {
  const c = cards.filter((x) => x.include);
  const td = 'style="vertical-align:top;padding:10px 12px;border-top:1px solid #dbe3ea;font-size:14px"';
  return `<div style="font:15px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#333;max-width:820px">
  <div style="background:#002147;color:#fff;padding:14px 18px;border-bottom:4px solid #e9d8a6;font-weight:600;font-size:18px">Briefing cards · week of ${esc(fmtDate(mon, { month: 'long', day: 'numeric', year: 'numeric' }))}</div>
  ${c.map((x) => { const e = x.ev, L = x.logistics; return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:16px 0;border:1px solid #dbe3ea;background:#fff">
    <tr><td colspan="3" style="background:#fffdf2;padding:10px 12px;border-bottom:2px solid #e9d8a6"><b style="color:#002147;font-size:16px">${esc(fmtDate(e.date))} · ${esc(fmtTime(e.start))}–${esc(fmtTime(e.end))}: ${esc(e.subject)}</b><br><span style="color:#5b6672">${esc(e.location || '')}</span></td></tr>
    <tr><td ${td} width="34%"><b style="color:#3c5a78">Who’s attending</b><br>${x.attendees.map((a) => `<b>${esc(a.name)}</b>${a.title ? `, ${esc(a.title)}` : ''}${a.bio ? `<br><span style="color:#5b6672">${esc(a.bio)}</span>` : ''}`).join('<br><br>') || '—'}</td>
    <td ${td} width="33%"><b style="color:#3c5a78">Talking points</b><ul style="margin:4px 0;padding-left:18px">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></td>
    <td ${td} width="33%"><b style="color:#3c5a78">Logistics and timing</b><br>${L_FIELDS.filter(([k]) => L[k]).map(([k, l]) => `<b>${l}:</b> ${esc(k === 'arrive' || k === 'leave' ? fmtTime(L[k]) : L[k])}`).join('<br>')}</td></tr></table>`; }).join('')}
  <p style="color:#5b6672;font-size:12px">Prepared by ${esc(DB().settings.myName)}. Please don’t forward outside the office.</p></div>`;
}
const weekEmailText = (cards) => cards.filter((x) => x.include).map((x) => { const e = x.ev, L = x.logistics; return `${fmtDate(e.date)} ${fmtTime(e.start)}: ${e.subject}\n${e.location || ''}\n\nWho's attending:\n${x.attendees.map((a) => `- ${a.name}${a.title ? ', ' + a.title : ''}${a.bio ? ': ' + a.bio : ''}`).join('\n') || '-'}\n\nTalking points:\n${x.points.map((p) => '- ' + p).join('\n')}\n\nLogistics:\n${L_FIELDS.filter(([k]) => L[k]).map(([k, l]) => `${l}: ${k === 'arrive' || k === 'leave' ? fmtTime(L[k]) : L[k]}`).join('\n')}`; }).join('\n\n————————\n\n');

PAGES.comb = {
  title: 'Comb',
  async render(el) {
    const def = [0, 5, 6].includes(new Date().getDay()) ? addDays(weekStart(today()), 7) : weekStart(today());
    const mon = UI.combWeek || def;
    el.innerHTML = phead('comb', `<span class="mark navyback" style="display:inline-flex;color:#e9d8a6;padding:12px">${ICON.comb.replace(/20/g, '32')}</span>`, 'Comb', 'A briefing card for every event and meeting on the AG’s calendar: who’s attending and their bios, talking points, logistics and timing. Edit, then send the week’s cards in one email.', `<button class="btn" onclick="window.print()">Print</button><button class="btn primary" id="cb-send">Send the week</button>`) +
      `<div class="filters"><button class="btn" id="cb-prev">‹ Previous week</button><div class="serif" style="font-size:22px;color:var(--navy);padding:6px 4px">Week of ${esc(fmtDate(mon, { month: 'long', day: 'numeric', year: 'numeric' }))}</div><button class="btn" id="cb-next">Next week ›</button><button class="btn sm" id="cb-ppl">People and bios (${Object.keys(CB().people).length})</button></div><div id="cb-cards"><p class="muted">Reading the AG’s calendar…</p></div>`;
    $('#cb-prev', el).onclick = () => { UI.combWeek = addDays(mon, -7); render(); };
    $('#cb-next', el).onclick = () => { UI.combWeek = addDays(mon, 7); render(); };
    $('#cb-ppl', el).onclick = peopleManager;
    const cards = await weekCards(mon);
    UI.combCards = cards;
    const sent = CB().sent.find((s) => s.week === mon);
    $('#cb-cards', el).innerHTML = (sent ? `<div class="demo-banner">Sent ${esc(fmtDate(sent.date))} to ${esc(sent.to)}.</div>` : '') + (cards.length ? cards.map((c) => cardHTML(c)).join('') : '<div class="empty">Nothing on the AG’s calendar this week.</div>');
    $$('[data-ced]', el).forEach((b) => b.onclick = () => editCard(cards.find((c) => c.ev.id === b.dataset.ced)));
    $$('[data-inc]', el).forEach((i) => i.onchange = () => { const c = cards.find((x) => x.ev.id === i.dataset.inc); saveCard(c, { include: i.checked }); render(); });
    $('#cb-send', el).onclick = () => sendWeek(cards, mon);
  },
};
function saveCard(c, patch = {}) { CB().cards[c.ev.id] = Object.assign({ include: c.include, attendees: c.attendees, points: c.points, logistics: c.logistics }, CB().cards[c.ev.id] || {}, patch); Store.save(); }
function editCard(c) {
  const md = modal({ title: c.ev.subject, wide: true, body: `<p class="small muted">${esc(fmtLong(c.ev.date))} · ${esc(fmtTime(c.ev.start))} · ${esc(c.ev.location || '')}</p><div class="grid2"><div>
      <h4>Who’s attending</h4><div id="ce-att">${c.attendees.map((a, i) => attRow(a, i)).join('')}</div><button class="btn sm" id="ce-addp">Add a person</button>
      <h4>Talking points <span class="tiny muted">one per line</span></h4><textarea id="ce-pts" style="min-height:180px">${esc(c.points.join('\n'))}</textarea></div>
    <div><h4>Logistics and timing</h4>${L_FIELDS.map(([k, l]) => `<div class="field"><label for="ce-${k}">${l}</label>${k === 'notes' ? `<textarea id="ce-${k}">${esc(c.logistics[k] || '')}</textarea>` : `<input id="ce-${k}" ${k === 'arrive' || k === 'leave' ? 'type="time"' : ''} value="${esc(c.logistics[k] || '')}">`}</div>`).join('')}</div></div>`,
    foot: `<button class="btn primary" data-save>Save card</button><button class="btn" data-reset>Reset to calendar</button><button class="btn" data-x>Cancel</button>` });
  $('#ce-addp', md.el).onclick = () => { $('#ce-att', md.el).insertAdjacentHTML('beforeend', attRow({ name: '', title: '', bio: '' }, Date.now())); };
  $('[data-reset]', md.el).onclick = () => { delete CB().cards[c.ev.id]; Store.save(); md.close(); render(); };
  $('[data-save]', md.el).onclick = () => {
    const att = $$('.att-row', md.el).map((r) => ({ name: $('[data-k=name]', r).value.trim(), title: $('[data-k=title]', r).value.trim(), bio: $('[data-k=bio]', r).value.trim() })).filter((a) => a.name);
    for (const a of att) if (a.title || a.bio) CB().people[a.name] = { title: a.title, bio: a.bio };
    const lg = Object.fromEntries(L_FIELDS.map(([k]) => [k, $('#ce-' + k, md.el).value]));
    saveCard(c, { attendees: att, points: $('#ce-pts', md.el).value.split('\n').map((s) => s.trim()).filter(Boolean), logistics: lg });
    md.close(); render();
  };
}
const attRow = (a) => `<div class="att-row card tight flat" style="margin-bottom:8px"><div class="grid2"><input data-k="name" placeholder="Name" value="${esc(a.name)}"><input data-k="title" placeholder="Title / organization" value="${esc(a.title)}"></div><textarea data-k="bio" placeholder="Short bio: who they are and why they matter to the AG" style="min-height:60px;margin-top:6px">${esc(a.bio)}</textarea></div>`;
function peopleManager() {
  const P = CB().people;
  const md = modal({ title: 'People and bios', wide: true, body: `<p class="desc">Bios you write on a card are saved here and filled in automatically the next time that person is on the AG’s calendar.</p>${Object.entries(P).map(([n, p]) => `<div class="item"><div class="body"><b>${esc(n)}</b>${p.title ? `, ${esc(p.title)}` : ''}<div class="small muted">${esc(p.bio)}</div></div><button class="btn sm danger" data-pd="${esc(n)}">Remove</button></div>`).join('') || '<div class="empty">None yet.</div>'}` });
  $$('[data-pd]', md.el).forEach((b) => b.onclick = () => { delete P[b.dataset.pd]; Store.save(); md.close(); peopleManager(); });
}
function sendWeek(cards, mon) {
  const s = DB().settings, inc = cards.filter((c) => c.include);
  if (!inc.length) return toast('No cards are included in the weekly email');
  const html = weekEmailHTML(cards, mon), subject = `Briefing cards: week of ${fmtDate(mon, { month: 'long', day: 'numeric' })}`;
  const md = modal({ title: 'Send the week’s cards', wide: true, body: `<div class="grid2"><div class="field"><label for="sw-to">To</label><input id="sw-to" value="${esc(s.combTo)}" placeholder="name@agutah.gov; another@agutah.gov"></div><div class="field"><label for="sw-cc">CC</label><input id="sw-cc" value="${esc(s.combCc)}"></div></div>
    <p class="small muted">${plural(inc.length, 'card')} in this email.${Graph.connected ? '' : ' Outlook isn’t connected yet, so Apis copies the formatted email; paste it into the draft that opens.'}</p><div class="card flat" style="max-height:420px;overflow:auto">${html}</div>`,
    foot: `<button class="btn primary" data-go>${Graph.connected ? 'Send' : 'Copy and open draft'}</button><button class="btn" data-x>Cancel</button>` });
  $('[data-go]', md.el).onclick = async () => {
    s.combTo = $('#sw-to', md.el).value; s.combCc = $('#sw-cc', md.el).value;
    const to = s.combTo.split(/[;,]/).map((x) => x.trim()).filter(Boolean), cc = s.combCc.split(/[;,]/).map((x) => x.trim()).filter(Boolean);
    if (!to.length) return toast('Add at least one recipient');
    if (Graph.connected) await Mail.send({ to, cc, subject, html, body: weekEmailText(cards) });
    else { await copyText(weekEmailText(cards), html); window.open(Mail.composeUrl({ to, cc, subject, body: '' }), '_blank', 'noopener'); }
    CB().sent.push({ week: mon, date: today(), to: to.join(', ') }); Store.save(); md.close(); render();
  };
}
DEMOS.comb = {
  title: 'Comb',
  load() { Object.assign(CB().people, samplePeople()); },
  steps: () => [
    ['Cards build themselves from the calendar', 'Apis + Outlook calendar', `<p>For every event on the AG's calendar, Comb makes a card with the time, place and attendees, the drive time from the previous stop (using Swarm's places), the arrival and leave-by times, and starter talking points.</p>${cardHTML({ ev: { id: 'demo', date: addDays(weekStart(today()), 7), start: '11:30', end: '13:00', subject: 'Ogden Rotary Club luncheon: remarks on scams targeting seniors', location: 'Eccles Conference Center, Ogden' }, include: true, edited: true, attendees: [{ name: 'Dana Whitlock (sample)', title: 'President, Ogden Rotary Club', bio: 'Retired banker; has led the club since 2025. Will introduce the AG.' }], points: ['Thank Dana Whitlock and the club.', 'Main message on protecting seniors from scams, with one tip they can use today.', 'Likely questions and short answers.'], logistics: { arrive: '11:20', leave: '10:30', drive: '50 min from House (38.8 mi)', parking: 'Front lot, reserved space', contact: 'Marcus Feld (sample), (801) 555-0100', dress: 'Business attire' } }, false)}`],
    ['Bios fill in from what you’ve written before', 'Apis', `<p>Once you write a bio for someone, it's saved and filled in the next time they're on the calendar.</p>`],
    ['You edit in one place', 'You', `<p><b>Edit</b> opens the card: add people, rewrite talking points, fill in parking, the entrance and the day-of contact. Untick internal meetings to keep them out of the weekly email.</p>`],
    ['Send the week', 'Apis + Outlook', `<p><b>Send the week</b> builds one formatted email with every included card and sends it from your Outlook to whoever you choose (the AG, the chief of staff, communications). Until Outlook is connected, it copies the formatted email and opens a draft.</p>`],
  ],
};
