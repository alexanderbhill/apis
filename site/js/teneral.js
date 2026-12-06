/* Teneral: the Student Advisory Council hub. (A teneral bee is a newly emerged adult, fresh out of its cell.)
   Only the coordinator uses this page. */
'use strict';
const SAC = () => DB().sac;
const memberBy = (q) => { q = String(q || '').toLowerCase(); return SAC().members.find((m) => m.email.toLowerCase() === q || m.parentEmail?.toLowerCase() === q); };
const activeMembers = () => SAC().members.filter((m) => m.status !== 'inactive');

/* ---------- reading emails ---------- */
const EXCUSE_RX = /(excus|absen|miss(ing)?\b|won'?t be able|can'?t make|cannot make|not be able to (attend|make)|unable to attend)/i;
const PROJECT_RX = /legacy\s*project/i;
function excuseReason(text) {
  const t = text.toLowerCase();
  if (/(tournament|game|meet\b|competition|concert|debate|recital|rehearsal|practice|band|choir|team|play\b|musical)/.test(t)) return 'School activity';
  if (/(doctor|dentist|orthodont|sick|ill\b|appointment|surgery|medical|hospital)/.test(t)) return 'Medical';
  if (/(funeral|family|wedding|travel|vacation|trip|out of town|grandm|grandp)/.test(t)) return 'Family';
  if (/(work|job|shift)/.test(t)) return 'Work';
  if (/(test|exam|ap |act\b|sat\b|finals)/.test(t)) return 'Testing';
  return 'Not stated';
}
function membersIn(msg) { // the sender plus any member named or emailed in the message or attachment
  const text = `${msg.subject}\n${msg.body}\n${msg.attachment?.text || ''}`.toLowerCase();
  const found = new Set();
  const s = memberBy(msg.from); if (s) found.add(s.id);
  for (const m of SAC().members) if (text.includes(m.email.toLowerCase()) || text.includes(m.name.toLowerCase())) found.add(m.id);
  return [...found];
}
async function scanInbox() {
  const since = addDays(today(), -60);
  const msgs = await Graph.mail('excuse OR excused OR absence OR missing OR "legacy project" OR "permission form" OR "permission slip"', since);
  const seen = new Set(SAC().seenMail);
  let ex = 0, pr = 0, slips = 0;
  for (const m of msgs) {
    if (seen.has(m.id)) continue;
    const isMember = !!memberBy(m.from);
    const txt = `${m.subject}\n${m.body}`;
    const fromM = SAC().members.find((x) => x.email.toLowerCase() === m.from.toLowerCase() || (x.parentEmail || '').toLowerCase() === m.from.toLowerCase());
    if (fromM && m.attachment && /permission|slip|consent|waiver|release/i.test(`${m.attachment.name} ${m.subject}`)) {
      if (!fromM.slip) { fromM.slip = { name: m.attachment.name, date: m.date, viaEmail: true }; slips++; }
      seen.add(m.id); continue;
    }
    const isProject = PROJECT_RX.test(m.subject) || (m.attachment && /legacy|proposal/i.test(m.attachment.name)) || (PROJECT_RX.test(m.body) && !EXCUSE_RX.test(txt));
    if (isProject) {
      SAC().projects.unshift({ id: 'p-' + uid(), mailId: m.id, members: membersIn(m), fromName: m.fromName, from: m.from, subject: m.subject, text: (m.attachment?.text || m.body).trim(), emailBody: m.body, attachment: m.attachment?.name || '', received: m.date, status: 'new', comments: '', grade: '', sample: !!m.sample });
      pr++;
    } else if (EXCUSE_RX.test(txt) && isMember) {
      SAC().excusals.unshift({ id: 'x-' + uid(), mailId: m.id, memberId: memberBy(m.from).id, subject: m.subject, body: m.body, date: m.date, meeting: '', reason: excuseReason(txt), status: 'new', sample: !!m.sample });
      ex++;
    } else continue;
    seen.add(m.id);
  }
  SAC().seenMail = [...seen];
  // attach each excusal to the next meeting after the email was sent
  const meets = await sacMeetings(addDays(today(), -60), addDays(today(), 120));
  for (const x of SAC().excusals) if (!x.meeting) { const m = meets.find((e) => e.date >= x.date); x.meeting = m ? m.date : ''; }
  Store.save();
  return { ex, pr, slips };
}
async function sacMeetings(from, to) {
  const evs = await Graph.events('mine', from, to);
  return evs.filter((e) => /student advisory|agsac|\bsac\b/i.test(e.subject) || (e.categories || []).includes('AGSAC'));
}

/* ---------- suggested feedback on legacy projects ----------
   Today: a rubric plus your own past graded proposals (the closest match is quoted so your voice carries over).
   Later: the same inputs go to a language model through the backend (prompt below, "Copy prompt for Claude"). */
const RUBRIC = [
  { k: 'Problem', rx: /(problem|issue|need|because|struggl|lost|risk|almost|affect|danger|rising|increase)/i, good: 'You clearly explain the problem and why it matters', fix: 'Start with the problem: who is affected, and how do you know it’s a real need in your community?' },
  { k: 'Audience', rx: /(seniors|students|teens|parents|classes|community|junior high|middle school|elementary|families|drivers|residents|peers)/i, good: 'you know exactly who you’re trying to reach', fix: 'Name your audience specifically (which school, which group, roughly how many people).' },
  { k: 'Partner', rx: /(partner|counselor|division|police|sheriff|center|shelter|office|club|city|principal|teacher|library|nonprofit|church|organization|ag's|attorney general)/i, good: 'you’ve identified partners who make this credible', fix: 'Find a partner (a counselor, a city office, a nonprofit, or a division of the AG’s office) who can open doors and make the content trustworthy.' },
  { k: 'Measure', rx: /(\d{2,}|survey|goal|measure|track|feedback|reach|at least|before and after|pre\/post)/i, good: 'you have a measurable goal', fix: 'Add a number goal and a way to measure it, like a before-and-after survey or a count of people reached.' },
  { k: 'Timeline', rx: /(jan|feb|mar|apr|may\b|june|august|sept|oct|nov|dec|week|month|timeline|by (spring|summer|winter))/i, good: 'your timeline is realistic', fix: 'Sketch a month-by-month timeline that finishes before the end-of-year council meeting.' },
  { k: 'AG connection', rx: /(attorney general|\bag\b|consumer protection|scam|fraud|fentanyl|drug|cyber|online safety|trafficking|victim|law|rights|privacy|bully)/i, good: 'it connects well to the work of the Attorney General’s office', fix: 'Tie the project to the AG office’s work (consumer protection, online safety, drug prevention, victims’ rights, or civic education) so the office can help.' },
  { k: 'Lasting', rx: /(continue|after (i|we) graduate|hand off|ongoing|sustain|next year|every year|template|toolkit|guide)/i, good: 'you’ve thought about how it keeps going', fix: 'Think about what lasts after you’re done: a handout, a toolkit, or a club that takes it over.' },
];
const words = (t) => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) || []);
function similar(a, b) { const A = words(a), B = words(b); let n = 0; A.forEach((w) => B.has(w) && n++); return n / Math.max(1, Math.min(A.size, B.size)); }
function suggestFeedback(p) {
  const text = p.text || '';
  const hits = RUBRIC.filter((r) => r.rx.test(text)), miss = RUBRIC.filter((r) => !r.rx.test(text));
  const short = text.split(/\s+/).length < 60;
  const score = hits.length - (short ? 2 : 0);
  const grade = score >= 6 ? 'A' : score >= 4 ? 'B' : score >= 2 ? 'C' : 'Needs revision';
  const names = p.members.map((id) => SAC().members.find((m) => m.id === id)?.name.split(' ')[0]).filter(Boolean);
  const hello = names.length ? `Hi ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]},` : 'Hi,';
  const best = SAC().graded.map((g) => [g, similar(text, g.text)]).sort((a, b) => b[1] - a[1])[0];
  const lines = [hello, '', 'Thank you for sending in your legacy project proposal.'];
  if (hits.length) lines.push(`What's working: ${hits.slice(0, 3).map((h, i) => i ? h.good : h.good.charAt(0).toUpperCase() + h.good.slice(1)).join(', ')}.`);
  if (short) lines.push('Right now the proposal is quite short, so I can’t yet tell how it will work. Please add more detail so we can help you succeed.');
  if (miss.length) { lines.push('', 'To make it stronger:'); miss.slice(0, 4).forEach((m) => lines.push(`• ${m.fix}`)); }
  lines.push('', grade === 'A' ? 'This is ready to go. Send me your first milestone date and let me know how the office can help.' : 'Please send a revised version within two weeks. I’m happy to talk it through before or after our next meeting.', '', DB().settings.sacSignature);
  return { text: lines.join('\n'), grade, hits: hits.map((h) => h.k), miss: miss.map((m) => m.k), similar: best && best[1] > 0.15 ? best[0] : null };
}
function claudePrompt(p) {
  const ex = SAC().graded.map((g) => `Proposal: ${g.text}\nGrade: ${g.grade}\nMy comments: ${g.comments}`).join('\n\n');
  return `You help me give feedback on high school students' legacy project proposals for the Utah Attorney General's Student Advisory Council. Match the tone, length and standards of my past comments.\n\nMy past graded proposals:\n\n${ex || '(none yet)'}\n\nNew proposal from ${projectNames(p)}:\n${p.text}\n\nWrite a short email to the student(s): what's working, 2–4 specific improvements, and a next step. Suggest a grade (A, B, C or Needs revision) on the first line.`;
}
const projectNames = (p) => p.members.map((id) => SAC().members.find((m) => m.id === id)?.name).filter(Boolean).join(' and ') || p.fromName || p.from;

/* ---------- emails ---------- */
function meetingEmail(ev, kind) {
  const s = DB().settings;
  const when = `${fmtLong(ev.date)}, ${fmtTime(ev.start)}–${fmtTime(ev.end)}`;
  const subject = kind === 'day' ? `Today: ${s.sacShort} meeting at ${fmtTime(ev.start)}` : `${s.sacShort} meeting next week: ${fmtDate(ev.date, { weekday: 'long', month: 'long', day: 'numeric' })}`;
  const body = `Hi everyone,\n\n${kind === 'day' ? 'A reminder that our council meeting is today.' : 'Our next council meeting is one week from today.'}\n\nWhen: ${when}\nWhere: ${ev.location}\n${ev.joinUrl ? `Joining virtually: ${ev.joinUrl}\n` : 'Joining virtually: the Teams link is in the calendar invitation.\n'}${ev.body ? `\n${ev.body}\n` : ''}\nPlease arrive 10 minutes early and bring your legacy project notes. If you can't attend, reply to this email before the meeting with the reason so you can be excused.\n\nSee you there,\n${s.sacSignature}`;
  return { subject, body };
}

/* ---------- page ---------- */
PAGES.teneral = {
  title: 'Teneral',
  render(el) {
    const sac = SAC();
    const newEx = sac.excusals.filter((x) => x.status === 'new').length;
    const newPr = sac.projects.filter((p) => p.status !== 'sent').length;
    const pend = sac.applications.filter((a) => a.status === 'pending').length;
    const st = subtabs('teneral', [['overview', 'Overview'], ['roster', 'Roster', activeMembers().length], ['applications', 'Applications', pend, pend > 0], ['excusals', 'Excusals', newEx, newEx > 0], ['projects', 'Legacy projects', newPr, newPr > 0], ['meetings', 'Meetings & reminders'], ['outreach', 'School outreach']], 'overview');
    el.innerHTML = phead('teneral', LOGO.teneral(56), 'Teneral', `Your Student Advisory Council hub: applications, roster and permission slips, excusals and legacy projects read from your Outlook, meeting reminders and school outreach.`, `<button class="btn primary" id="t-scan">Check Outlook</button>`) + (activeMembers().length ? '' : `<div class="demo-banner">No council members yet. Approve applications, import your roster, or press <b>Demo → Load sample data</b> to try every feature with a sample council.</div>`) + st.html + `<div id="t-body"></div>`;
    $('#t-scan', el).onclick = async () => { const r = await scanInbox(); toast(`Found ${plural(r.ex, 'new excusal')}, ${plural(r.pr, 'new legacy project')} and ${plural(r.slips, 'permission form')}${Graph.connected ? '' : ' (sample inbox)'}`); render(); };
    TEN[st.cur]($('#t-body', el));
  },
};
const TEN = {};

TEN.overview = async (el) => {
  const sac = SAC(), mem = activeMembers();
  const noSlip = mem.filter((m) => !m.slip).length;
  const submitted = new Set(sac.projects.flatMap((p) => p.members));
  const meets = await sacMeetings(today(), addDays(today(), 90));
  const next = meets[0];
  const cands = mem.filter((m) => m.leader), chair = mem.find((m) => m.role === 'Chair'), vice = mem.find((m) => m.role === 'Vice Chair');
  el.innerHTML = `<div class="grid4" style="margin-bottom:22px">
    <div class="stat"><b>${mem.length}</b><span>members</span></div>
    <div class="stat ${noSlip ? 'warn' : ''}"><b>${noSlip}</b><span>missing a permission form</span></div>
    <div class="stat"><b>${submitted.size}/${mem.length}</b><span>legacy projects in</span></div>
    <div class="stat ${sac.excusals.some((x) => x.status === 'new') ? 'warn' : ''}"><b>${sac.excusals.filter((x) => x.status === 'new').length}</b><span>excusals to answer</span></div></div>
  <div class="grid2"><div class="card"><h2>Next meeting</h2>${next ? `<p class="serif" style="font-size:22px;margin:4px 0;color:var(--navy)">${esc(fmtLong(next.date))}</p><p style="margin:0">${esc(fmtTime(next.start))}–${esc(fmtTime(next.end))} · ${esc(next.location)}</p><p class="small muted">${esc(next.body || '')}</p>
     <p class="small"><b>${daysUntil(next.date)} days away.</b> Week-before reminder: ${reminderState(next, 'week')}. Day-of reminder: ${reminderState(next, 'day')}.</p><button class="btn" data-sub="teneral:meetings">Reminders</button>${next.sample ? ' <span class="pill muted">sample event</span>' : ''}` : '<p class="muted">No council meeting on your calendar in the next 90 days. Meetings are found by the words “Student Advisory Council” or “AGSAC” in the title.</p>'}</div>
    <div class="card"><h2>Needs you</h2><ul class="small">
      ${sac.applications.filter((a) => a.status === 'pending').length ? `<li><a href="#teneral-applications">${plural(sac.applications.filter((a) => a.status === 'pending').length, 'application')} waiting for approval</a></li>` : ''}
      ${sac.excusals.filter((x) => x.status === 'new').length ? `<li><a href="#teneral-excusals">${plural(sac.excusals.filter((x) => x.status === 'new').length, 'excusal request')} to answer</a></li>` : ''}
      ${sac.projects.filter((p) => p.status !== 'sent').length ? `<li><a href="#teneral-projects">${plural(sac.projects.filter((p) => p.status !== 'sent').length, 'legacy project')} to review</a></li>` : ''}
      ${noSlip ? `<li><a href="#teneral-roster">${plural(noSlip, 'member')} without a permission form</a></li>` : ''}
      ${mem.length - submitted.size > 0 && mem.length ? `<li><a href="#teneral-projects">${plural(mem.length - submitted.size, 'member')} haven’t sent a legacy project</a></li>` : ''}
    </ul><p class="small muted">Press <b>Check Outlook</b> to look for new excusals, proposals and emailed permission forms.</p></div></div>
  <div class="card"><h2>Chair and Vice Chair</h2><p class="desc">${cands.length} members asked to be considered. Their answers are in each profile.</p>
    <div class="grid2"><div class="field"><label for="ld-c">Chair</label><select id="ld-c"><option value="">Not chosen</option>${cands.map((m) => `<option value="${m.id}" ${chair?.id === m.id ? 'selected' : ''}>${esc(m.name)} · ${esc(m.school)}</option>`).join('')}</select></div>
    <div class="field"><label for="ld-v">Vice Chair</label><select id="ld-v"><option value="">Not chosen</option>${cands.map((m) => `<option value="${m.id}" ${vice?.id === m.id ? 'selected' : ''}>${esc(m.name)} · ${esc(m.school)}</option>`).join('')}</select></div></div>
    ${cands.length ? `<details><summary class="small"><b>Compare candidates’ leadership answers</b></summary>${cands.map((m) => `<div class="item"><div class="body"><b>${esc(m.name)}</b> <span class="small muted">${esc(m.school)} · ${esc(m.grade)}</span><div class="small" style="white-space:pre-wrap">${esc(m.answers?.leaderWhy || 'No answer on file.')}</div></div></div>`).join('')}</details>` : ''}</div>`;
  const pick = (role, id) => { for (const m of SAC().members) if (m.role === role) m.role = ''; const m = SAC().members.find((x) => x.id === id); if (m) m.role = role; Store.save(); render(); };
  $('#ld-c', el).onchange = (e) => pick('Chair', e.target.value); $('#ld-v', el).onchange = (e) => pick('Vice Chair', e.target.value);
};
function reminderState(ev, kind) {
  const sent = SAC().sentReminders[ev.id + ':' + kind];
  if (sent) return `<span class="pill ok">sent ${esc(fmtDate(sent))}</span>`;
  const due = kind === 'week' ? addDays(ev.date, -7) : ev.date;
  return due < today() ? `<span class="pill warn">missed (${esc(fmtDate(due))})</span>` : `<span class="pill gold">due ${esc(fmtDate(due))}</span>`;
}

TEN.roster = (el) => {
  const q = (UI.rq || '').toLowerCase();
  const list = SAC().members.filter((m) => !q || `${m.name} ${m.school} ${m.email} ${m.district}`.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  const done = new Set(SAC().projects.flatMap((p) => p.members));
  el.innerHTML = `<div class="filters"><div class="field grow" style="flex:1"><label for="rq">Search</label><input id="rq" type="search" value="${esc(UI.rq || '')}" placeholder="Name, school, district"></div>
    <button class="btn" id="r-add">Add member</button><label class="btn">Import CSV<input type="file" id="r-csv" accept=".csv" hidden></label><button class="btn" id="r-exp">Export CSV</button>
    <button class="btn" id="r-slips">Ask for missing slips</button></div>
    ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Name</th><th>School</th><th>Grade</th><th>Attends</th><th>Permission form</th><th>Legacy project</th><th>Absences</th><th></th></tr></thead><tbody>
    ${list.map((m) => `<tr class="${m.status === 'inactive' ? 'off' : ''}"><td><b>${esc(m.name)}</b>${m.role ? ` <span class="pill solid">${esc(m.role)}</span>` : ''}<div class="tiny muted">${esc(m.email)}</div></td><td>${esc(m.school)}<div class="tiny muted">${esc(m.district || '')}</div></td><td>${esc(m.grade)}</td><td>${m.attend === 'Virtually' ? 'Virtually' : m.attend ? 'In person' : '—'}</td>
      <td>${m.slip ? `<span class="pill ok">On file</span> <span class="tiny muted">${esc(fmtDate(m.slip.date))}</span>` : '<span class="pill warn">Missing</span>'}</td>
      <td>${done.has(m.id) ? '<span class="pill ok">Sent in</span>' : '<span class="pill muted">Not yet</span>'}</td>
      <td class="r">${Object.values(m.attendance || {}).filter((v) => v !== 'present').length}</td>
      <td><button class="btn sm" data-prof="${m.id}">Profile</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No members match.</div>'}`;
  const rq = $('#rq', el); rq.oninput = () => { UI.rq = rq.value; TEN.roster(el); $('#rq', el).focus(); $('#rq', el).setSelectionRange(rq.value.length, rq.value.length); };
  $$('[data-prof]', el).forEach((b) => b.onclick = () => profile(b.dataset.prof));
  $('#r-add', el).onclick = () => profile(null);
  $('#r-exp', el).onclick = () => download('agsac-roster.csv', toCSV(SAC().members.map((m) => ({ ...m, slip: m.slip ? 'yes' : 'no' })), ['name', 'email', 'phone', 'school', 'district', 'grade', 'parentName', 'parentEmail', 'slip']));
  $('#r-csv', el).onchange = async (e) => {
    const rows = parseCSV(await e.target.files[0].text()); let n = 0;
    const pick = (r, ...keys) => { for (const k of Object.keys(r)) if (keys.some((x) => k.toLowerCase().includes(x))) return r[k]; return ''; };
    for (const r of rows) {
      const email = pick(r, 'student email', 'email'); if (!email || memberBy(email)) continue;
      SAC().members.push({ id: 'm-' + uid(), name: pick(r, 'name') || `${pick(r, 'first')} ${pick(r, 'last')}`.trim(), email, phone: pick(r, 'phone'), school: pick(r, 'school'), district: pick(r, 'district'), grade: pick(r, 'grade'), parentName: pick(r, 'parent name', 'guardian name'), parentEmail: pick(r, 'parent email', 'guardian email'), slip: /yes|true|on file/i.test(pick(r, 'slip', 'permission')) ? { name: 'on file', date: today() } : null, joined: today(), attendance: {} });
      n++;
    }
    Store.save(); toast(`Imported ${plural(n, 'member')}`); render();
  };
  $('#r-slips', el).onclick = () => {
    const miss = activeMembers().filter((m) => !m.slip);
    if (!miss.length) return toast('Every member has a permission slip on file');
    Mail.send({ bcc: miss.flatMap((m) => [m.email, m.parentEmail].filter(Boolean)), subject: `${DB().settings.sacShort}: permission form needed`, body: `Hello,\n\nWe don't have a signed parent permission slip on file yet for your student's membership on the ${DB().settings.sacName}. Please sign the permission form (${DB().settings.permissionFormUrl || PERMISSION_FORM_URL}) and reply to this email with a signed copy (a PDF or a clear photo is fine) before our next meeting.\n\nThank you,\n${DB().settings.sacSignature}` });
  };
};
function profile(id) {
  const m = id ? SAC().members.find((x) => x.id === id) : { id: 'm-' + uid(), name: '', email: '', school: '', grade: '', district: '', phone: '', parentName: '', parentEmail: '', slip: null, attendance: {}, joined: today(), notes: '' };
  const projects = SAC().projects.filter((p) => p.members.includes(m.id));
  const exc = SAC().excusals.filter((x) => x.memberId === m.id);
  const f = (k, l, t = 'text') => `<div class="field"><label for="pf-${k}">${l}</label><input id="pf-${k}" type="${t}" value="${esc(m[k] || '')}"></div>`;
  const md = modal({ title: id ? m.name : 'Add member', wide: true, body: `<div class="grid2"><div>${f('name', 'Name')}${f('email', 'Email', 'email')}${f('phone', 'Phone', 'tel')}${f('school', 'School')}<div class="grid2">${f('grade', 'Grade')}${f('district', 'District')}</div>${f('parentName', 'Parent or guardian')}${f('parentEmail', 'Parent email', 'email')}
    <div class="field"><label for="pf-notes">Notes</label><textarea id="pf-notes">${esc(m.notes || '')}</textarea></div></div>
    <div><h4>Permission form</h4>${m.slip ? `<p><span class="pill ok">On file</span> ${esc(m.slip.name)} · ${esc(fmtDate(m.slip.date))}</p>` : '<p><span class="pill warn">Missing</span></p>'}<label class="btn sm">Attach slip<input type="file" id="pf-slip" hidden></label>
    <h4>From the application</h4><p class="small">${m.attend ? `Attends ${esc(m.attend.toLowerCase())}. ` : ''}${m.birthdate ? `Born ${esc(fmtDate(m.birthdate, { month: 'short', day: 'numeric', year: 'numeric' }))}. ` : ''}${m.street ? `${esc(m.street)}, ${esc(m.city || '')} ${esc(m.zip || '')}. ` : ''}${m.leader ? 'Wants to be considered for Chair or Vice Chair.' : ''}</p>
    ${m.answers ? `<details><summary class="small"><b>Read their answers</b></summary>${ESSAYS.concat('heard').filter((k) => m.answers[k]).map((k) => `<div class="small" style="margin:8px 0"><b>${esc(FORM_FIELDS.find((f) => f.id === k).label)}</b><div style="white-space:pre-wrap">${esc(m.answers[k])}</div></div>`).join('')}</details>` : ''}
    <div class="field" style="margin-top:10px"><label for="pf-role">Council role</label><select id="pf-role">${['', 'Chair', 'Vice Chair'].map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${r || 'Member'}</option>`).join('')}</select></div>
    <h4>Legacy project</h4>${projects.length ? projects.map((p) => `<p class="small"><b>${esc(p.subject)}</b> · <span class="pill ${p.status === 'sent' ? 'ok' : 'gold'}">${p.status === 'sent' ? 'feedback sent' : 'to review'}</span>${p.grade ? ` · ${esc(p.grade)}` : ''}</p>`).join('') : '<p class="small muted">Nothing sent in yet.</p>'}
    <h4>Absences</h4>${exc.length ? exc.map((x) => `<p class="small">${esc(fmtDate(x.meeting || x.date))}: ${esc(x.reason)} · ${x.status === 'excused' ? '<span class="pill ok">excused</span>' : x.status === 'unexcused' ? '<span class="pill warn">not excused</span>' : '<span class="pill gold">pending</span>'}</p>`).join('') : '<p class="small muted">None.</p>'}
    <p class="tiny muted">Joined ${esc(fmtDate(m.joined))}${m.sample ? ' · sample student' : ''}</p></div></div>`,
    foot: `<button class="btn primary" data-save>Save</button>${id ? `<button class="btn" data-mail>Email</button><button class="btn danger" data-off>${m.status === 'inactive' ? 'Reactivate' : 'Mark inactive'}</button>` : ''}<button class="btn" data-x>Cancel</button>` });
  const slipIn = $('#pf-slip', md.el); slipIn.onchange = () => { m.slip = { name: slipIn.files[0].name, date: today() }; toast('Slip attached. Save to keep it.'); };
  $('[data-save]', md.el).onclick = () => {
    for (const k of ['name', 'email', 'phone', 'school', 'grade', 'district', 'parentName', 'parentEmail']) m[k] = $('#pf-' + k, md.el).value.trim();
    m.notes = $('#pf-notes', md.el).value; m.role = $('#pf-role', md.el).value;
    if (!m.name || !m.email) return toast('Name and email are needed');
    if (!id) SAC().members.push(m);
    Store.save(); md.close(); render();
  };
  if (id) {
    $('[data-mail]', md.el).onclick = () => Mail.send({ to: [m.email], subject: '', body: `Hi ${m.name.split(' ')[0]},\n\n` });
    $('[data-off]', md.el).onclick = () => { m.status = m.status === 'inactive' ? 'active' : 'inactive'; Store.save(); md.close(); render(); };
  }
}

TEN.applications = async (el) => {
  if (Graph.connected) { try { const r = await fetch('/api/applications'); if (r.ok) { const j = await r.json(); for (const a of j.applications || []) if (!SAC().applications.some((x) => x.id === a.id)) SAC().applications.push(a); Store.save(); } } catch {} }
  const F = UI.appF || (UI.appF = { status: 'pending', grade: '', leader: '', q: '' });
  const all = SAC().applications;
  const list = all.filter((a) => (!F.status || a.status === F.status) && (!F.grade || a.data.grade === F.grade) && (!F.leader || a.data.leader === F.leader) && (!F.q || `${appName(a.data)} ${a.data.school} ${a.data.city}`.toLowerCase().includes(F.q.toLowerCase())))
    .sort((x, y) => (y.score || 0) - (x.score || 0) || y.submitted.localeCompare(x.submitted));
  const formUrl = DB().settings.publicFormUrl || new URL('apply.html', location.href).href;
  const cnt = (st) => all.filter((a) => a.status === st).length;
  el.innerHTML = `<div class="card"><div class="spread"><div><h2>The application form</h2><p class="desc">The same 20 questions as the Microsoft Form, plus a permission-form upload and an in-person or virtual choice. Phone numbers, ZIP codes and birthdates are checked, and the Chair question only appears for students who want it.</p></div>
    <div class="row"><a class="btn primary" href="apply.html" target="_blank" rel="noopener">Open the form</a><button class="btn" id="a-link">Copy link</button><button class="btn" id="a-embed">Copy embed code</button></div></div>
    <div class="row"><label class="btn">Import Microsoft Forms responses (.xlsx or .csv)<input type="file" id="a-imp" accept=".xlsx,.csv" hidden></label><span class="small muted">In Forms: Responses → Open results in Excel, then import that file here. Each response becomes an application (or, if you choose, goes straight onto the roster).</span></div></div>
    <div class="grid4" style="margin-bottom:16px"><div class="stat"><b>${cnt('pending')}</b><span>waiting for a decision</span></div><div class="stat"><b>${cnt('approved')}</b><span>approved</span></div><div class="stat"><b>${cnt('declined')}</b><span>declined</span></div><div class="stat"><b>${all.filter((a) => a.data.leader === 'Yes' && a.status !== 'declined').length}</b><span>want to be Chair or Vice Chair</span></div></div>
    <div class="filters"><div class="field"><label for="af-s">Status</label><select id="af-s">${[['', 'All'], ['pending', 'Waiting'], ['approved', 'Approved'], ['declined', 'Declined']].map(([k, l]) => `<option value="${k}" ${F.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="af-g">Grade</label><select id="af-g"><option value="">All</option>${['Junior', 'Senior', 'Other'].map((g) => `<option ${F.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
      <div class="field"><label for="af-l">Chair interest</label><select id="af-l"><option value="">All</option><option ${F.leader === 'Yes' ? 'selected' : ''}>Yes</option><option ${F.leader === 'No' ? 'selected' : ''}>No</option></select></div>
      <div class="field grow" style="flex:1"><label for="af-q">Search</label><input id="af-q" type="search" value="${esc(F.q)}" placeholder="Name, school, city"></div>
      ${list.some((a) => a.status === 'pending') ? `<button class="btn primary" id="a-review">Review one by one</button>` : ''}</div>
    ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Applicant</th><th>School</th><th>Grade</th><th>Attends</th><th>Permission form</th><th>Chair</th><th class="r">Your score</th><th></th></tr></thead><tbody>${list.map((a) => { const d = a.data; return `<tr class="${a.status === 'declined' ? 'off' : ''}"><td><b>${esc(appName(d))}</b><div class="tiny muted">${esc(d.email)} · applied ${esc(fmtDate(a.submitted))}${a.sample ? ' · sample' : ''}${a.imported ? ' · from Microsoft Forms' : ''}</div></td>
      <td>${esc(d.school)}<div class="tiny muted">${esc(d.schoolCity || d.city || '')}</div></td><td>${esc(d.grade)}</td><td>${esc(d.attend === 'Virtually' ? 'Virtually' : d.attend ? 'In person' : '—')}</td>
      <td>${d.slip ? '<span class="pill ok">Uploaded</span>' : d.slipLater ? '<span class="pill gold">Parent emailing</span>' : '<span class="pill warn">None</span>'}</td><td>${d.leader === 'Yes' ? '<span class="pill solid">Yes</span>' : '<span class="muted">No</span>'}</td>
      <td class="r">${a.score ? '★'.repeat(a.score) : '—'}</td><td><div class="row"><button class="btn sm" data-view="${a.id}">Read</button>${a.status === 'pending' ? `<button class="btn sm primary" data-ok="${a.id}">Approve</button>` : `<span class="pill ${a.status === 'approved' ? 'ok' : 'muted'}">${esc(a.status)}</span>`}</div></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No applications match. They appear here as students submit the form, or import last year’s Microsoft Forms responses.</div>'}`;
  const set = (k, v) => { F[k] = v; TEN.applications(el); };
  $('#af-s', el).onchange = (e) => set('status', e.target.value); $('#af-g', el).onchange = (e) => set('grade', e.target.value); $('#af-l', el).onchange = (e) => set('leader', e.target.value);
  $('#af-q', el).onchange = (e) => set('q', e.target.value);
  $('#a-link', el).onclick = () => copyText(formUrl);
  $('#a-embed', el).onclick = () => copyText(`<iframe src="${formUrl}?embed=1" title="AG Student Advisory Council application" style="width:100%;min-height:2200px;border:0"></iframe>`);
  $('#a-imp', el).onchange = (e) => importForms(e.target.files[0]);
  $$('[data-view]', el).forEach((b) => b.onclick = () => readApp(list.map((a) => a.id), b.dataset.view));
  $$('[data-ok]', el).forEach((b) => b.onclick = () => approveApp(b.dataset.ok));
  const rv = $('#a-review', el); if (rv) rv.onclick = () => { const ids = list.filter((a) => a.status === 'pending').map((a) => a.id); readApp(ids, ids[0]); };
};
/* Read an application with every answer, score it 1–5, approve or decline, then move to the next.
   Keys: 1–5 score, A approve, D decline, → next, ← previous. */
function readApp(ids, id) {
  const a = SAC().applications.find((x) => x.id === id); if (!a) return;
  const d = a.data, i = ids.indexOf(id);
  const ans = (k) => { const f = FORM_FIELDS.find((x) => x.id === k); return d[k] ? `<div class="field"><div class="flabel">${esc(f.label)}</div><div style="white-space:pre-wrap">${esc(d[k])}</div></div>` : ''; };
  const age = d.birthdate ? ageOn(d.birthdate) : null;
  const md = modal({ title: `${appName(d)}${ids.length > 1 ? ` · ${i + 1} of ${ids.length}` : ''}`, wide: true, body: `<div class="grid2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)"><div>${ESSAYS.map(ans).join('')}${ans('heard')}</div>
    <div><div class="card tight flat"><b>${esc(d.school)}</b><div class="small">${esc(d.grade)} · ${esc(d.schoolCity || '')}</div><div class="small">${age != null ? `Age ${age}` : ''}${d.birthdate ? ` · born ${esc(fmtDate(d.birthdate, { month: 'short', day: 'numeric', year: 'numeric' }))}` : ''}</div>
      <div class="small">${esc(d.street || '')}${d.city ? `, ${esc(d.city)}` : ''} ${esc(d.zip || '')}</div><div class="small">${esc(d.email)} · ${esc(d.phone || '')}</div>
      <hr style="margin:10px 0"><div class="small"><b>Parent:</b> ${esc(d.parentName || '')}<br>${esc(d.parentEmail || '')} · ${esc(d.parentPhone || '')}</div>
      <div class="small" style="margin-top:6px"><b>Permission form:</b> ${d.slip ? `uploaded (${esc(d.slip.name)})` : d.slipLater ? 'parent will email it' : 'not yet'}</div><div class="small"><b>Attends:</b> ${esc(d.attend || '—')} · <b>Chair interest:</b> ${esc(d.leader || '—')}</div></div>
      <div class="field"><div class="flabel">Your score</div><div class="seg" id="ra-score">${[1, 2, 3, 4, 5].map((n) => `<button data-s="${n}" class="${a.score === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="field"><label for="ra-note">Private note</label><textarea id="ra-note" style="min-height:80px">${esc(a.note || '')}</textarea></div>
      <p class="tiny muted">Keys: 1–5 score · A approve · D decline · → next · ← back</p></div></div>`,
    foot: `${a.status === 'pending' ? '<button class="btn primary" data-ap>Approve</button><button class="btn" data-de>Decline</button>' : `<span class="pill ${a.status === 'approved' ? 'ok' : 'muted'}">${esc(a.status)}</span>`}<span style="flex:1"></span><button class="btn" data-pv ${i > 0 ? '' : 'disabled'}>‹ Back</button><button class="btn" data-nx ${i < ids.length - 1 ? '' : 'disabled'}>Next ›</button>`,
    onClose: () => { a.note = $('#ra-note', md.el)?.value ?? a.note; Store.save(); render(); } });
  const keep = () => { a.note = $('#ra-note', md.el).value; Store.save(); };
  const goTo = (j) => { keep(); md.el.remove(); readApp(ids, ids[j]); };
  $$('[data-s]', md.el).forEach((b) => b.onclick = () => { a.score = +b.dataset.s; keep(); $$('[data-s]', md.el).forEach((x) => x.classList.toggle('on', +x.dataset.s === a.score)); });
  const nx = () => i < ids.length - 1 ? goTo(i + 1) : md.close();
  $('[data-pv]', md.el).onclick = () => i > 0 && goTo(i - 1); $('[data-nx]', md.el).onclick = nx;
  if (a.status === 'pending') { $('[data-ap]', md.el).onclick = () => { keep(); approveApp(a.id, true); nx(); }; $('[data-de]', md.el).onclick = () => { keep(); a.status = 'declined'; Store.save(); nx(); }; }
  md.el.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA') return;
    if (/^[1-5]$/.test(e.key)) md.el.querySelector(`[data-s="${e.key}"]`).click();
    else if (e.key === 'ArrowRight') nx(); else if (e.key === 'ArrowLeft' && i > 0) goTo(i - 1);
    else if (a.status === 'pending' && (e.key === 'a' || e.key === 'A')) md.el.querySelector('[data-ap]').click();
    else if (a.status === 'pending' && (e.key === 'd' || e.key === 'D')) md.el.querySelector('[data-de]').click();
  });
  md.el.querySelector('.modal').tabIndex = -1; md.el.querySelector('.modal').focus();
}
/* Import the Microsoft Forms export ("Open results in Excel"). Columns are matched by question text. */
async function importForms(file) {
  if (!file) return;
  let rows;
  if (/\.csv$/i.test(file.name)) rows = parseCSV(await file.text());
  else {
    if (!window.XLSX) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = res; sc.onerror = () => rej(new Error('Could not load the Excel reader')); document.head.appendChild(sc); }).catch((e) => toast(e.message));
    if (!window.XLSX) return;
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false, dateNF: 'yyyy-mm-dd' });
  }
  if (!rows.length) return toast('No responses found in that file');
  const heads = Object.keys(rows[0]);
  const col = (needle) => heads.find((h) => h.toLowerCase().includes(needle));
  const C = {}; for (const f of FORM_FIELDS.filter((x) => x.ms)) C[f.id] = col(f.ms);
  const idCol = heads.find((h) => /^id$/i.test(h.trim())), timeCol = col('completion time') || col('start time');
  const toYmd = (v) => { if (!v) return ''; const s = String(v).trim(); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(m[1])}-${pad(m[2])}`; } const d = new Date(s); return isNaN(d) ? '' : ymd(d); };
  const splitAddr = (s) => { const m = String(s).match(/^(.*?),\s*([^,]+?),?\s*(?:UT|Utah)?\s*(\d{5})?\s*$/i); return m ? { street: m[1].trim(), city: m[2].replace(/\s*(UT|Utah)$/i, '').trim(), zip: m[3] || '' } : { street: String(s).trim(), city: '', zip: '' }; };
  const schoolCity = (s) => { const m = String(s).match(/,\s*([A-Za-z .]+?),?\s*(?:UT|Utah)\b/i); return m ? m[1].trim() : ''; };
  const md = modal({ title: `Import ${plural(rows.length, 'response')}`, body: `<p>Matched these questions: ${Object.entries(C).filter(([, v]) => v).length} of ${Object.keys(C).length}.</p><label class="check"><input type="radio" name="imp" value="app" checked> Add as applications to review</label><label class="check"><input type="radio" name="imp" value="mem"> These students are already accepted: put them straight on the roster</label><p class="small muted">Answers stay in this browser (and later in the office database). Students already imported are skipped.</p>`, foot: '<button class="btn primary" data-go>Import</button><button class="btn" data-x>Cancel</button>' });
  $('[data-go]', md.el).onclick = () => {
    const asMember = md.el.querySelector('[name=imp]:checked').value === 'mem'; let n = 0, skip = 0;
    for (const r of rows) {
      const g = (k) => C[k] ? String(r[C[k]] ?? '').trim() : '';
      const full = g('firstName').split(/\s+/); const email = g('email').toLowerCase();
      if (!email) continue;
      const msId = idCol ? `ms-${r[idCol]}` : `ms-${email}`;
      if (SAC().applications.some((a) => a.id === msId || a.data.email?.toLowerCase() === email) || memberBy(email)) { skip++; continue; }
      const addr = splitAddr(g('street'));
      const data = { firstName: full[0] || '', lastName: full.slice(1).join(' '), email, phone: cleanPhone(g('phone')) || g('phone'), birthdate: toYmd(g('birthdate')), ...addr, school: cleanSchool(g('school')), schoolCity: schoolCity(g('schoolCity')) || g('schoolCity'), grade: g('grade') || 'Other',
        parentName: g('parentName'), parentEmail: g('parentEmail').toLowerCase(), parentPhone: cleanPhone(g('parentPhone')) || g('parentPhone'), slip: null, slipLater: true, agree: true, attend: '',
        why: g('why'), passion: g('passion'), helped: g('helped'), accomplishment: g('accomplishment'), heard: g('heard'), leader: g('leader'), leaderWhy: g('leaderWhy') };
      const app = { id: msId, submitted: toYmd(timeCol ? r[timeCol] : '') || today(), status: 'pending', imported: true, data };
      SAC().applications.push(app); n++;
      if (asMember) approveApp(app.id, false, true);
    }
    Store.save(); md.close(); toast(`Imported ${plural(n, 'response')}${skip ? `, skipped ${skip} already here` : ''}`); render();
  };
}
function approveApp(id, keepOpen = false, quiet = false) {
  const a = SAC().applications.find((x) => x.id === id), d = a.data;
  if (memberBy(d.email)) { a.status = 'approved'; Store.save(); if (!keepOpen) render(); return; }
  const m = { id: 'm-' + uid(), name: appName(d), email: d.email, phone: d.phone, birthdate: d.birthdate, street: d.street, city: d.city, zip: d.zip, school: d.school, schoolCity: d.schoolCity, district: d.district || '', grade: d.grade,
    parentName: d.parentName, parentEmail: d.parentEmail, parentPhone: d.parentPhone, attend: d.attend || '', leader: d.leader === 'Yes', role: '', answers: Object.fromEntries(ESSAYS.concat('heard').map((k) => [k, d[k] || ''])),
    slip: d.slip ? { name: d.slip.name, date: a.submitted } : null, joined: today(), attendance: {}, sample: a.sample, appId: a.id };
  SAC().members.push(m); a.status = 'approved'; Store.save();
  if (quiet) return;
  const s = DB().settings;
  Mail.send({ to: [d.email], cc: [d.parentEmail].filter(Boolean), subject: `Welcome to the ${s.sacName}`, body: `Hi ${d.firstName},\n\nCongratulations! You've been accepted to the ${s.sacName}. We're excited to have you.\n\nWe meet for an hour once a month on a Wednesday at the Utah State Capitol${d.attend === 'Virtually' ? ', and you can join virtually' : ''}. You'll get the details for each meeting a week before and the morning of.\n\n${m.slip ? 'We have your signed permission form on file, thank you.' : `Before your first meeting, your parent or guardian needs to sign the permission form (${s.permissionFormUrl || PERMISSION_FORM_URL}) and email it to ${s.myEmail || 'me'}.`}\n\nWelcome aboard,\n${s.sacSignature}` });
  if (!keepOpen) render();
}

TEN.excusals = async (el) => {
  const xs = SAC().excusals.slice().sort((a, b) => (a.status === 'new' ? -1 : 1) - (b.status === 'new' ? -1 : 1) || b.date.localeCompare(a.date));
  el.innerHTML = `<p class="lede">Emails from council members asking to be excused. Apis matches the sender to the roster, ties the request to the next meeting, and suggests a reason. You decide, and the reply drafts itself.</p>
    ${xs.length ? `<div class="card">${xs.map((x) => { const m = SAC().members.find((y) => y.id === x.memberId) || { name: 'Unknown sender' }; return `<div class="item"><div class="body"><b>${esc(m.name)}</b> <span class="pill ${x.reason === 'Not stated' ? 'warn' : 'gold'}">${esc(x.reason)}</span> ${x.status === 'excused' ? '<span class="pill ok">Excused</span>' : x.status === 'unexcused' ? '<span class="pill warn">Not excused</span>' : ''}
      <div class="meta">${esc(x.subject)} · emailed ${esc(fmtDate(x.date))} · for the ${x.meeting ? esc(fmtDate(x.meeting)) : 'next'} meeting${x.sample ? ' · sample email' : ''}</div><div class="quote">${esc(x.body)}</div></div>
      <div class="acts">${x.status === 'new' ? `<button class="btn sm primary" data-ex="${x.id}:excused">Excuse</button><button class="btn sm" data-ex="${x.id}:unexcused">Don’t excuse</button>` : `<button class="btn sm" data-ex="${x.id}:new">Undo</button>`}</div></div>`; }).join('')}</div>` : `<div class="empty">No excusal emails yet. Press <b>Check Outlook</b>.</div>`}`;
  $$('[data-ex]', el).forEach((b) => b.onclick = () => {
    const [id, st] = b.dataset.ex.split(':'); const x = SAC().excusals.find((y) => y.id === id); const m = SAC().members.find((y) => y.id === x.memberId);
    x.status = st;
    if (m && x.meeting) { m.attendance = m.attendance || {}; if (st === 'new') delete m.attendance[x.meeting]; else m.attendance[x.meeting] = st; }
    Store.save();
    if (st !== 'new' && m) Mail.send({ to: [m.email], subject: 'RE: ' + x.subject, body: st === 'excused' ? `Hi ${m.name.split(' ')[0]},\n\nThanks for letting me know. You're excused from the ${fmtDate(x.meeting, { month: 'long', day: 'numeric' })} meeting. I'll send the notes afterward.\n\n${DB().settings.sacSignature}` : `Hi ${m.name.split(' ')[0]},\n\nThanks for letting me know. Under council policy this absence isn't excused${x.reason === 'Not stated' ? ' because a reason wasn’t given; reply with the reason and I’ll take another look' : ''}.\n\n${DB().settings.sacSignature}` });
    render();
  });
};

TEN.projects = (el) => {
  const sac = SAC(), done = new Set(sac.projects.flatMap((p) => p.members));
  const missing = activeMembers().filter((m) => !done.has(m.id));
  el.innerHTML = `<div class="spread" style="margin-bottom:14px"><p class="lede" style="margin:0">Proposals emailed to you, as text or an attachment, become tiles. Apis drafts comments from your past grading and the rubric; you edit and send.</p>
    <div class="row"><button class="btn" id="p-graded">Past graded proposals (${sac.graded.length})</button><button class="btn ${missing.length ? 'primary' : ''}" id="p-remind" ${missing.length ? '' : 'disabled'}>Remind ${missing.length} who haven’t sent one</button></div></div>
    ${sac.projects.length ? `<div class="tiles">${sac.projects.map((p) => `<div class="ptile ${p.status}"><div class="spread"><span class="pill ${p.status === 'sent' ? 'ok' : p.status === 'drafted' ? '' : 'gold'}">${p.status === 'sent' ? 'Feedback sent' : p.status === 'drafted' ? 'Draft saved' : 'New'}</span><span class="tiny muted">${esc(fmtDate(p.received))}</span></div>
      <h3>${esc(projTitle(p))}</h3><div class="who">${p.members.map((id) => { const m = sac.members.find((x) => x.id === id); return m ? `<b>${esc(m.name)}</b> <span class="tiny muted">${esc(m.email)}</span>` : ''; }).join('<br>') || esc(p.from)}</div>
      ${p.attachment ? `<div class="tiny">Attachment: ${esc(p.attachment)}</div>` : ''}<div class="snippet">${esc(p.text)}</div>
      <div class="row" style="margin-top:auto"><button class="btn sm primary" data-rev="${p.id}">${p.status === 'sent' ? 'View' : 'Review and comment'}</button>${p.grade ? `<span class="pill solid">${esc(p.grade)}</span>` : ''}</div></div>`).join('')}</div>` : '<div class="empty">No proposals yet. Press <b>Check Outlook</b>.</div>'}
    ${missing.length ? `<div class="card" style="margin-top:22px"><h2>Haven’t sent a legacy project (${missing.length})</h2><p class="small">${missing.map((m) => esc(m.name)).join(', ')}</p></div>` : ''}`;
  $$('[data-rev]', el).forEach((b) => b.onclick = () => review(b.dataset.rev));
  $('#p-remind', el).onclick = () => Mail.send({ bcc: missing.map((m) => m.email), subject: `${DB().settings.sacShort}: legacy project proposal reminder`, body: `Hi everyone,\n\nA friendly reminder to send me your legacy project proposal. A few paragraphs is plenty: the problem you want to work on, who it helps, any partners, how you'll measure success, and a rough timeline. You can reply with text or attach a document. Working with a partner? Include their name and email.\n\nThanks,\n${DB().settings.sacSignature}` });
  $('#p-graded', el).onclick = gradedManager;
};
const projTitle = (p) => {
  const t = p.text.match(/(?:title|project)\s*:\s*(.+)/i)?.[1]?.replace(/[.\s]+$/, '');
  const s = p.subject.replace(/^(re:|fw:|fwd:)\s*/i, '').replace(/\b(my|our)?\s*legacy\s*project( proposal)?[:\s-]*/i, '').trim();
  return (t || (s.length > 3 ? s : `Legacy project from ${projectNames(p).split(' ')[0]}`)).slice(0, 80);
};
function review(id) {
  const p = SAC().projects.find((x) => x.id === id);
  const s = suggestFeedback(p);
  if (!p.comments) p.comments = s.text;
  const to = p.members.map((mid) => SAC().members.find((m) => m.id === mid)?.email).filter(Boolean);
  const md = modal({ title: projTitle(p), wide: true, body: `<div class="grid2"><div><h4>Proposal from ${esc(projectNames(p))}</h4>${p.attachment ? `<p class="tiny">From the attachment ${esc(p.attachment)}</p>` : ''}<div class="quote" style="max-height:340px;overflow:auto">${esc(p.text)}</div>
      <div class="ai"><b>Rubric check.</b> Has: ${esc(s.hits.join(', ') || 'none yet')}. Missing: ${esc(s.miss.join(', ') || 'nothing')}. Suggested grade: <b>${esc(s.grade)}</b>.${s.similar ? `<br><b>Closest past proposal:</b> “${esc(s.similar.title)}” (${esc(s.similar.grade)}). You wrote: <i>${esc(s.similar.comments)}</i>` : ''}</div></div>
    <div><div class="field"><label for="rv-c">Comments to send (edit freely)</label><textarea id="rv-c" style="min-height:330px">${esc(p.comments)}</textarea></div>
      <div class="row"><div class="field" style="width:180px"><label for="rv-g">Grade</label><select id="rv-g">${['', 'A', 'B', 'C', 'Needs revision'].map((g) => `<option ${g === (p.grade || s.grade) ? 'selected' : ''}>${g}</option>`).join('')}</select></div><button class="btn sm" id="rv-re">Re-draft</button><button class="btn sm" id="rv-ai">Copy prompt for Claude</button></div>
      <p class="tiny muted">Sends to ${esc(to.join(', ') || p.from)}.</p></div></div>`,
    foot: `<button class="btn primary" data-send>${Mail.label()}</button><button class="btn" data-draft>Save draft</button><label class="check" style="margin-left:8px"><input type="checkbox" id="rv-ex" checked> Save as a graded example after sending</label><button class="btn" data-x style="margin-left:auto">Close</button>` });
  const keep = () => { p.comments = $('#rv-c', md.el).value; p.grade = $('#rv-g', md.el).value; };
  $('#rv-re', md.el).onclick = () => { $('#rv-c', md.el).value = suggestFeedback(p).text; };
  $('#rv-ai', md.el).onclick = () => copyText(claudePrompt(p));
  $('[data-draft]', md.el).onclick = () => { keep(); p.status = p.status === 'sent' ? 'sent' : 'drafted'; Store.save(); md.close(); render(); };
  $('[data-send]', md.el).onclick = async () => {
    keep();
    await Mail.send({ to: to.length ? to : [p.from], subject: `RE: ${p.subject}`, body: p.comments });
    p.status = 'sent'; p.sentAt = today();
    if ($('#rv-ex', md.el).checked && p.grade) SAC().graded.push({ id: 'g-' + uid(), title: projTitle(p) + ` (${new Date().getFullYear()})`, grade: p.grade, text: p.text, comments: p.comments.replace(/^Hi.*\n+/, '').split('\n\n' + DB().settings.sacSignature)[0] });
    Store.save(); md.close(); render();
  };
}
function gradedManager() {
  const g = SAC().graded;
  const md = modal({ title: 'Past graded proposals', wide: true, body: `<p class="desc">These teach Apis how you grade. Add last year's proposals with your grade and comments; every proposal you send feedback on can be added automatically.</p>
    ${g.map((x) => `<div class="item"><div class="body"><b>${esc(x.title)}</b> <span class="pill solid">${esc(x.grade)}</span><div class="small">${esc(x.text)}</div><div class="quote">${esc(x.comments)}</div></div><button class="btn sm danger" data-del="${x.id}">Remove</button></div>`).join('') || '<div class="empty">None yet.</div>'}
    <hr><h4>Add one</h4><div class="grid2"><div class="field"><label for="gm-t">Title</label><input id="gm-t"></div><div class="field"><label for="gm-g">Grade</label><input id="gm-g" placeholder="A, B, C…"></div></div>
    <div class="field"><label for="gm-x">Proposal text</label><textarea id="gm-x"></textarea></div><div class="field"><label for="gm-c">Your comments</label><textarea id="gm-c"></textarea></div>`,
    foot: `<button class="btn primary" data-add>Add</button><button class="btn" data-x>Close</button>` });
  $$('[data-del]', md.el).forEach((b) => b.onclick = () => { SAC().graded = g.filter((x) => x.id !== b.dataset.del); Store.save(); md.close(); gradedManager(); });
  $('[data-add]', md.el).onclick = () => { const v = (k) => $('#gm-' + k, md.el).value.trim(); if (!v('x')) return toast('Add the proposal text'); g.push({ id: 'g-' + uid(), title: v('t') || 'Past proposal', grade: v('g'), text: v('x'), comments: v('c') }); Store.save(); md.close(); gradedManager(); };
}

TEN.meetings = async (el) => {
  const meets = await sacMeetings(addDays(today(), -45), addDays(today(), 120));
  const up = meets.filter((m) => m.date >= today()), past = meets.filter((m) => m.date < today());
  const mem = activeMembers();
  el.innerHTML = `<p class="lede">Council meetings come from your Outlook calendar (any event with “Student Advisory Council” or “AGSAC” in the title). Each one gets a reminder a week before and the morning of, BCC’d to every active member${Graph.connected ? '' : '. Until Outlook is connected, each reminder opens as a draft for you to send'}.</p>
  ${up.length ? up.map((ev) => `<div class="card"><div class="spread"><div><h3 style="margin:0">${esc(fmtLong(ev.date))}</h3><div class="small">${esc(fmtTime(ev.start))}–${esc(fmtTime(ev.end))} · ${esc(ev.location)}${ev.sample ? ' · <span class="muted">sample event</span>' : ''}</div></div><button class="btn sm" data-att="${ev.id}">Attendance</button></div>
    <div class="tablewrap" style="margin-top:12px"><table class="t"><thead><tr><th>Reminder</th><th>Goes out</th><th>Status</th><th></th></tr></thead><tbody>
    ${['week', 'day'].map((k) => `<tr><td>${k === 'week' ? 'One week before' : 'Morning of'}</td><td>${esc(fmtDate(k === 'week' ? addDays(ev.date, -7) : ev.date))}</td><td>${reminderState(ev, k)}</td><td><button class="btn sm" data-prev="${ev.id}:${k}">Preview</button> <button class="btn sm primary" data-send="${ev.id}:${k}" ${mem.length ? '' : 'disabled'}>${Graph.connected ? 'Send now' : 'Open draft'}</button></td></tr>`).join('')}
    </tbody></table></div></div>`).join('') : '<div class="empty">No upcoming council meetings on your calendar.</div>'}
  ${past.length ? `<div class="card"><h2>Past meetings</h2>${past.map((ev) => `<div class="item"><div class="body">${esc(fmtLong(ev.date))}<div class="meta">${esc(ev.location)}</div></div><button class="btn sm" data-att="${ev.id}">Attendance</button></div>`).join('')}</div>` : ''}`;
  const find = (id) => meets.find((m) => m.id === id);
  $$('[data-prev]', el).forEach((b) => b.onclick = () => { const [id, k] = b.dataset.prev.split(':'); const e = meetingEmail(find(id), k); modal({ title: 'Reminder preview', body: dmail(DB().settings.myName, `BCC: ${mem.length} members`, e.subject, `<div style="white-space:pre-wrap">${esc(e.body)}</div>`) }); });
  $$('[data-send]', el).forEach((b) => b.onclick = async () => { const [id, k] = b.dataset.send.split(':'); const ev = find(id); const e = meetingEmail(ev, k); await Mail.send({ bcc: mem.map((m) => m.email), ...e }); SAC().sentReminders[ev.id + ':' + k] = today(); Store.save(); render(); });
  $$('[data-att]', el).forEach((b) => b.onclick = () => attendance(find(b.dataset.att)));
};
function attendance(ev) {
  const mem = activeMembers();
  const md = modal({ title: `Attendance · ${fmtDate(ev.date)}`, body: mem.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Member</th><th>Status</th></tr></thead><tbody>${mem.map((m) => { const v = (m.attendance || {})[ev.date] || ''; return `<tr><td>${esc(m.name)}</td><td><select data-m="${m.id}">${[['', '—'], ['present', 'Present'], ['excused', 'Excused'], ['unexcused', 'Absent, not excused']].map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No members.</div>', foot: `<button class="btn primary" data-save>Save</button><button class="btn" data-allp>Mark the rest present</button>` });
  $('[data-allp]', md.el).onclick = () => $$('select[data-m]', md.el).forEach((s) => { if (!s.value) s.value = 'present'; });
  $('[data-save]', md.el).onclick = () => { $$('select[data-m]', md.el).forEach((s) => { const m = mem.find((x) => x.id === s.dataset.m); m.attendance = m.attendance || {}; if (s.value) m.attendance[ev.date] = s.value; else delete m.attendance[ev.date]; }); Store.save(); md.close(); toast('Attendance saved'); };
}

TEN.outreach = (el) => {
  const sch = SAC().schools, s = DB().settings;
  const q = (UI.oq || '').toLowerCase();
  const list = sch.filter((x) => !q || `${x.name} ${x.district} ${x.city}`.toLowerCase().includes(q));
  const withMail = list.filter((x) => x.email && !x.sentAt);
  if (!s.adText) s.adText = `Hello,\n\nThe Office of the Utah Attorney General is recruiting high school students for the ${s.sacName} for the coming school year. Members meet monthly with the Attorney General and office leaders, learn how the office protects Utahns, and complete a legacy project that serves their community.\n\nAny student in grades 9–12 may apply. Applications are open through August 31 at:\n${s.publicFormUrl || new URL('apply.html', location.href).href}\n\nWould you please share this with students who would be a good fit, or post it in your school newsletter? A flyer is attached.\n\nThank you,\n${s.sacSignature}`;
  el.innerHTML = `<div class="grid2"><div class="card"><h2>The advertisement</h2><p class="desc">Goes to school counseling offices by BCC, in batches of 50 so Outlook doesn't block it.</p>
    <div class="field"><label for="o-subj">Subject</label><input id="o-subj" value="${esc(s.adSubject || `Recruiting students for the ${s.sacName}`)}"></div><div class="field"><label for="o-text">Message</label><textarea id="o-text" style="min-height:260px">${esc(s.adText)}</textarea></div>
    <button class="btn primary" id="o-send" ${withMail.length ? '' : 'disabled'}>${Graph.connected ? 'Send' : 'Open draft'} to the next ${Math.min(50, withMail.length)} schools</button> <span class="small muted">${withMail.length} not yet contacted</span></div>
    <div class="card"><h2>Utah high schools</h2><p class="desc">Load the state’s list: on the Utah State Board of Education’s <a href="https://schools.utah.gov/schoolsdirectory" target="_blank" rel="noopener">Utah Schools Directory</a>, show the email column, export to CSV and import it here. Apis keeps schools that teach grade 12. Add counselor emails where the directory only has a principal.</p>
    <div class="row"><label class="btn">Import directory CSV<input type="file" id="o-csv" accept=".csv" hidden></label><button class="btn" id="o-add">Add a school</button><button class="btn" id="o-exp">Export</button></div>
    <div class="grid3" style="margin-top:14px"><div class="stat"><b>${sch.length}</b><span>schools</span></div><div class="stat"><b>${sch.filter((x) => x.email).length}</b><span>with an email</span></div><div class="stat"><b>${sch.filter((x) => x.sentAt).length}</b><span>contacted</span></div></div></div></div>
    <div class="filters"><div class="field grow" style="flex:1"><label for="oq">Search schools</label><input id="oq" type="search" value="${esc(UI.oq || '')}"></div></div>
    ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>School</th><th>District</th><th>City</th><th>Email</th><th>Contacted</th></tr></thead><tbody>${list.map((x) => `<tr><td><b>${esc(x.name)}</b>${x.sample ? ' <span class="tiny muted">sample</span>' : ''}</td><td>${esc(x.district)}</td><td>${esc(x.city)}</td><td><input data-sem="${x.id}" type="email" value="${esc(x.email)}" placeholder="add an email"></td><td>${x.sentAt ? `<span class="pill ok">${esc(fmtDate(x.sentAt))}</span>` : '<span class="pill muted">no</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No schools yet.</div>'}`;
  $('#o-subj', el).oninput = (e) => { s.adSubject = e.target.value; Store.save(); };
  $('#o-text', el).oninput = (e) => { s.adText = e.target.value; Store.save(); };
  const oq = $('#oq', el); oq.oninput = () => { UI.oq = oq.value; TEN.outreach(el); const n = $('#oq', el); n.focus(); n.setSelectionRange(oq.value.length, oq.value.length); };
  $$('[data-sem]', el).forEach((i) => i.onchange = () => { sch.find((x) => x.id === i.dataset.sem).email = i.value.trim(); Store.save(); });
  $('#o-send', el).onclick = async () => { const batch = withMail.slice(0, 50); await Mail.send({ to: [s.myEmail].filter(Boolean), bcc: batch.map((x) => x.email), subject: $('#o-subj', el).value, body: $('#o-text', el).value }); batch.forEach((x) => x.sentAt = today()); Store.save(); render(); };
  $('#o-add', el).onclick = () => { sch.push({ id: 's-' + uid(), name: 'New school', district: '', city: '', email: '' }); Store.save(); render(); };
  $('#o-exp', el).onclick = () => download('agsac-schools.csv', toCSV(sch, ['name', 'district', 'city', 'email', 'sentAt']));
  $('#o-csv', el).onchange = async (e) => {
    const rows = parseCSV(await e.target.files[0].text()); let n = 0;
    const col = (r, ...ks) => { for (const k of Object.keys(r)) if (ks.some((x) => k.toLowerCase().includes(x))) return r[k]; return ''; };
    for (const r of rows) {
      const name = col(r, 'school name', 'institution', 'name'); if (!name) continue;
      const hi = col(r, 'high grade', 'grade high', 'highest', 'grades'); const type = col(r, 'type', 'level');
      if (hi && !/12/.test(hi) && !/high/i.test(type + name)) continue;
      if (sch.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
      sch.push({ id: 's-' + uid(), name, district: col(r, 'district', 'lea'), city: col(r, 'city'), email: col(r, 'email'), sentAt: null }); n++;
    }
    Store.save(); toast(`Added ${plural(n, 'school')}`); render();
  };
};

DEMOS.teneral = {
  title: 'Teneral',
  load() { const s = sampleSac(); Object.assign(SAC(), { members: s.members, applications: s.applications, graded: s.graded, schools: s.schools, excusals: [], projects: [], seenMail: [], sentReminders: {} }); DB().sample.inbox = s.inbox; setTimeout(() => scanInbox().then(render), 0); },
  steps: () => {
    const s = sampleSac(), meet = nextSacMeeting(today());
    return [
      ['Students apply on the website', 'Student', `<p>In August, students fill out the council application on Apis's own public page (no Microsoft Form needed) and upload their signed parent permission slip.</p><div class="card tight"><b>Grace Okafor</b> · Hillcrest High School · grade 10 <span class="pill warn">No slip yet</span></div>`],
      ['You approve; they get a profile', 'You', `<p>Approving creates the member's profile with their school, parent contact and slip status, and opens a welcome email (CC'd to the parent) that asks for the slip if it's missing.</p>`],
      ['Excusals are read from Outlook', 'Apis + Outlook', `<p><b>Check Outlook</b> finds emails from members asking to miss a meeting, matches the sender to the roster, ties it to the next meeting and suggests a reason.</p>${dmail(s.members[1].name, 'you', s.inbox[0].subject, `<div style="white-space:pre-wrap">${esc(s.inbox[0].body)}</div>`)}<div class="ai"><b>Apis:</b> Noah Castillo · School activity · for the ${esc(fmtDate(meet))} meeting. <span class="btn sm primary">Excuse</span></div>`],
      ['Legacy projects become tiles', 'Apis + Outlook', `<p>Proposals sent as email text or as an attachment become tiles with each student's name and email (a partner named in the email is added to the tile).</p><div class="ptile new" style="max-width:420px"><h3>Know Your Rights Before You Drive</h3><div class="who"><b>Mia Patel</b><br><b>Lucas Fernandez</b></div><div class="tiny">Attachment: Patel-Fernandez Legacy Proposal.docx</div></div>`],
      ['Suggested comments in your voice', 'Apis', `<p>Apis checks the proposal against a rubric (problem, audience, partner, measurable goal, timeline, link to the AG's work, what lasts) and quotes your comments on the most similar past proposal. You edit, pick a grade and send. With an AI service connected, the same inputs produce a full draft.</p><div class="ai"><b>Closest past proposal:</b> “Social media awareness posts (2025)” (C). <i>Good topic, but this needs more shape...</i></div>`],
      ['Remind the stragglers', 'You', `<p>The page lists who hasn't sent a proposal. One button BCCs them a reminder.</p>`],
      ['Meeting reminders, on time', 'Apis + Outlook calendar', `<p>Your next council meeting comes from your calendar. Apis sends the reminder a week before and the morning of to every active member.</p>${dmail(DB().settings.myName, 'BCC: all members', meetingEmail({ date: meet, start: '16:00', end: '17:30', location: 'Utah State Capitol, Senate Building Room 210' }, 'week').subject, 'Hi everyone, our next council meeting is one week from today...')}`],
      ['Recruit statewide', 'You', `<p>Import the state's school directory and send the recruiting advertisement to every high school's counseling office, 50 at a time, tracking who has been contacted.</p>`],
    ];
  },
};
