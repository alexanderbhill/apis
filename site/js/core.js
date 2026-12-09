/* Apis core: helpers, the saved data, the router, dialogs, the uniform Demo button, and Outlook drafts. */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------- dates (local, never UTC) ---------- */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const fmtDate = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => s ? parseYmd(s).toLocaleDateString('en-US', o) : '';
const fmtLong = (s) => fmtDate(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'a.m.' : 'p.m.'}`; };
const daysUntil = (s) => Math.round((parseYmd(s) - parseYmd(today())) / 864e5);
const weekStart = (s) => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }; // Monday
const schoolYearStart = (s) => { const d = parseYmd(s); const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-09-01`; }; // council year runs September to May
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const firstName = (n) => String(n || '').replace(/ \(sample\)/, '').trim().split(/\s+/)[0];
const joinNames = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : (a[0] || '');
const S = (x) => x && x.sample ? ' <span class="smp">sample</span>' : ''; // the one label every sample item carries
const folderDate = (s) => { const d = parseYmd(s); return `${pad(d.getMonth() + 1)}.${pad(d.getDate())}.${String(d.getFullYear()).slice(2)}`; };

/* ---------- saved data ----------
   Everything lives in one object. In this first version it is kept in the browser (localStorage). When the office
   backend is turned on (functions/, Cloudflare D1), Store.sync() sends it there instead; nothing else changes. */
const KEY = 'apis.v1';
const Store = {
  data: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { d = null; }
    this.data = Object.assign(clone(DEFAULTS), d || {});
    for (const k of Object.keys(DEFAULTS)) if (typeof DEFAULTS[k] === 'object' && !Array.isArray(DEFAULTS[k])) this.data[k] = Object.assign(clone(DEFAULTS[k]), this.data[k] || {});
    this.migrate(this.data);
    return this.data;
  },
  migrate(d) { // older saved data → current shape
    delete d.settings.sacShort; delete d.sac.excusals; delete d.sac.meetings; delete d.sac.outreach;
    if (d.swarm.vehicles) { if (!d.swarm.vehicle && d.swarm.vehicles[0]) d.swarm.vehicle = d.swarm.vehicles[0]; delete d.swarm.vehicles; delete d.swarm.fuel; }
    for (const m of d.sac.members || []) delete m.attendance;
    for (const r of Object.values(d.sac.roll || {})) for (const [k, v] of Object.entries(r.s || {})) if (v === 'E') r.s[k] = 'A'; // "excused" is no longer used
    if (d.nectar) delete d.nectar.follow;
    if (d.swarm.vehicle) { delete d.swarm.vehicle.vin; delete d.swarm.vehicle.fuelCard; }
    if (d.sampleMode === undefined) { d.sampleMode = true; loadSamples(d); } // first visit: sample data everywhere, at once
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode: keep in memory */ } },
  reset() { try { localStorage.removeItem(KEY); } catch {} this.load(); },
};
const DB = () => Store.data;
/* Sample data is all or nothing: one switch (masthead, or Apiary → Your data) fills or empties every tab together. */
function setSampleMode(on) { const d = DB(); d.sampleMode = on; if (on) loadSamples(d); else clearSamples(d); Store.save(); render(); toast(on ? 'Sample data is on in every tab. Each sample item is labeled.' : 'Sample data removed from every tab. Your own entries stay.'); }

/* ---------- toast + dialogs ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
function modal({ title, body, foot = '', wide = false, cls = '', onClose }) {
  const s = document.createElement('div');
  s.className = 'scrim';
  s.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="${wide ? 'width:min(1100px,100%)' : ''}"><div class="mh"><h3>${esc(title)}</h3><button aria-label="Close" data-x>×</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  const close = () => { s.remove(); document.removeEventListener('keydown', key); onClose && onClose(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-x]')) close(); });
  document.addEventListener('keydown', key);
  document.body.appendChild(s);
  const f = s.querySelector('input,textarea,select'); if (f) f.focus();
  return { el: s, close };
}
function confirmBox(msg, yes = 'Yes') {
  return new Promise((res) => {
    const m = modal({ title: 'Please confirm', body: `<p>${msg}</p>`, foot: `<button class="btn primary" data-ok>${esc(yes)}</button><button class="btn" data-x>Cancel</button>`, onClose: () => res(false) });
    m.el.querySelector('[data-ok]').onclick = () => { res(true); m.el.remove(); };
  });
}
async function copyText(text, html) {
  try {
    if (html && window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    else await navigator.clipboard.writeText(text);
    toast('Copied');
    return true;
  } catch { toast('Copy was blocked by the browser. Select the text and copy it instead.'); return false; }
}
function download(name, text, type = 'text/csv') {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  catch { copyText(text); }
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim());
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
const toCSV = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');

/* ---------- email: Outlook drafts now, Microsoft Graph later ----------
   Until Outlook is connected, every "send" opens a draft in Outlook on the web for you to check and send yourself.
   Once connected (Graph Mail.Send), Mail.send() sends from your mailbox and the same buttons say "Send". */
const Mail = {
  composeUrl({ to = [], cc = [], bcc = [], subject = '', body = '' }) {
    const q = new URLSearchParams();
    if (to.length) q.set('to', to.join(';'));
    if (cc.length) q.set('cc', cc.join(';'));
    if (bcc.length) q.set('bcc', bcc.join(';'));
    q.set('subject', subject); q.set('body', body);
    return `https://outlook.office.com/mail/deeplink/compose?${q.toString().replace(/\+/g, '%20')}`;
  },
  async send(msg) {
    if (Graph.connected) { const r = await Graph.sendMail(msg); toast(r.ok ? 'Sent from your Outlook' : 'Outlook did not send it: ' + (r.error || 'unknown error')); return r.ok; }
    const url = this.composeUrl(msg);
    if (url.length > 7500) { // very long bodies don't fit in a link; copy and open a blank draft
      await copyText(msg.body, msg.html);
      toast('The message is long, so it was copied. Paste it into the draft that opened.');
      window.open(this.composeUrl({ ...msg, body: '' }), '_blank', 'noopener');
    } else window.open(url, '_blank', 'noopener');
    return true;
  },
  label() { return Graph.connected ? 'Send' : 'Open draft in Outlook'; },
};

/* ---------- the uniform Demo button ----------
   Every page registers a walk-through: steps that show what the page does once Outlook, the calendar and the shared
   Excel files are connected. Steps are mock-ups; nothing is sent. Every step is the same size, so paging through
   doesn't jump. Sample data is a separate, site-wide switch (setSampleMode). */
const DEMOS = {};
function demoButton(key) { return `<button class="btn demo" data-demo="${key}">${ICON.play} Demo</button>`; }
function openDemo(key) {
  const d = DEMOS[key]; if (!d) return;
  const steps = d.steps(); let i = 0;
  const m = modal({ title: `Demo · ${d.title}`, cls: 'demo', body: '<div data-step class="dstep"></div>', foot: `<span class="small muted" data-count></span><span style="flex:1"></span><button class="btn" data-prev>Back</button><button class="btn primary" data-next>Next</button>` });
  const show = () => {
    const [h, who, html] = steps[i];
    m.el.querySelector('[data-step]').innerHTML = `<div class="steps">${steps.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div><div class="who-tag">${esc(who)}</div><h3>${esc(h)}</h3>${html}`;
    m.el.querySelector('[data-prev]').disabled = i === 0;
    m.el.querySelector('[data-next]').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    m.el.querySelector('[data-count]').textContent = `${i + 1} of ${steps.length}`;
  };
  m.el.querySelector('[data-prev]').onclick = () => { if (i > 0) { i--; show(); } };
  m.el.querySelector('[data-next]').onclick = () => { if (i < steps.length - 1) { i++; show(); } else m.close(); };
  m.el.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') m.el.querySelector('[data-next]').click(); if (e.key === 'ArrowLeft') m.el.querySelector('[data-prev]').click(); });
  show();
}
const dmail = (from, to, subj, body, cc) => `<div class="dmail"><div class="dmail-hd"><div><span class="muted">From</span> ${esc(from)}</div><div><span class="muted">To</span> ${esc(to)}</div>${cc ? `<div><span class="muted">CC</span> ${esc(cc)}</div>` : ''}<div><span class="muted">Subject</span> <b>${esc(subj)}</b></div></div><div class="dmail-body">${body}</div></div>`;

/* ---------- page header ---------- */
function phead(key, mark, title, what, tools = '') {
  return `<div class="phead">${mark}<div><h2 class="pt">${esc(title)}</h2><p class="what">${what}</p></div><div class="tools">${tools}${DEMOS[key] ? demoButton(key) : ''}</div></div>`;
}

/* ---------- one week navigator, used by Comb and Swarm ---------- */
function weekNav(mon, { nextOff = false, todayBtn = true } = {}) {
  const sun = addDays(mon, 6), same = mon.slice(0, 7) === sun.slice(0, 7);
  const label = `${fmtDate(mon, { month: 'short', day: 'numeric' })} – ${same ? parseYmd(sun).getDate() : fmtDate(sun, { month: 'short', day: 'numeric' })}${sun.slice(0, 4) !== today().slice(0, 4) ? ', ' + sun.slice(0, 4) : ''}`;
  return `<div class="weeknav" role="group" aria-label="Week"><button class="btn" data-wk="-7" aria-label="Previous week">‹</button><span class="wk"><span class="wkpre">Week of </span><b>${esc(label)}</b></span><button class="btn" data-wk="7" aria-label="Next week" ${nextOff ? 'disabled' : ''}>›</button>${todayBtn ? '<button class="btn sm" data-wk="0">This week</button>' : ''}</div>`;
}

/* ---------- router ---------- */
const PAGES = {}; // key -> {title, icon, render(el)}
const ORDER = ['retinue', 'teneral', 'swarm', 'comb', 'pollen', 'nectar', 'apiary'];
const UI = { page: 'retinue', sub: {} };
function go(p) { location.hash = p; }
function render() {
  const h = location.hash.replace('#', '').split('-');
  UI.page = PAGES[h[0]] ? h[0] : 'retinue';
  if (h[1]) UI.sub[UI.page] = h.slice(1).join('-');
  $('#nav').innerHTML = ORDER.filter((k) => PAGES[k]).map((k) => `<a href="#${k}" class="${k === UI.page ? 'on' : ''}" ${k === UI.page ? 'aria-current="page"' : ''}>${ICON[k] || ''}${esc(PAGES[k].title)}</a>`).join('');
  $('#conn').innerHTML = `<span class="st ${Graph.connected ? 'on' : ''}">${Graph.connected ? 'Microsoft 365 connected' : 'Outlook not connected yet'}</span><button class="sw ${DB().sampleMode ? 'on' : ''}" id="smp-sw" role="switch" aria-checked="${!!DB().sampleMode}">Sample data <b>${DB().sampleMode ? 'on' : 'off'}</b></button>`;
  $('#smp-sw').onclick = () => setSampleMode(!DB().sampleMode);
  const on = $('#nav a.on'), nv = $('#nav'); if (on && nv.scrollWidth > nv.clientWidth) nv.scrollLeft = on.offsetLeft - (nv.clientWidth - on.offsetWidth) / 2;
  const el = $('#page');
  el.innerHTML = '';
  PAGES[UI.page].render(el);
  document.title = `${PAGES[UI.page].title} · Apis`;
  const sec = PAGES[UI.page].anchors && h[1] && document.getElementById(PAGES[UI.page].anchors + h.slice(1).join('-')); // shareable links to a section, e.g. #retinue-driving
  if (location.hash !== UI.lastHash) { if (sec) requestAnimationFrame(() => sec.scrollIntoView()); else if (UI.page !== UI.lastPage) scrollTo(0, 0); }
  UI.lastHash = location.hash; UI.lastPage = UI.page;
}
function subtabs(page, list, def) {
  const cur = UI.sub[page] && list.some((t) => t[0] === UI.sub[page]) ? UI.sub[page] : def;
  UI.sub[page] = cur;
  return { cur, html: `<div class="subtabs" role="tablist">${list.map(([k, l, n, hot]) => `<button role="tab" data-sub="${page}:${k}" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}">${esc(l)}${n ? ` <span class="n ${hot ? 'hot' : ''}">${n}</span>` : ''}</button>`).join('')}</div>` };
}
document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-demo]'); if (d) { openDemo(d.dataset.demo); return; }
  const s = e.target.closest('[data-sub]'); if (s) { const [p, k] = s.dataset.sub.split(':'); UI.sub[p] = k; history.replaceState(null, '', `#${p}-${k}`); UI.lastHash = location.hash; render(); }
});
window.addEventListener('hashchange', render);
