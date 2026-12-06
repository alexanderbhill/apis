/* Microsoft 365 connection (Outlook mail, calendars, OneDrive/SharePoint Excel and documents).
   The site asks the office backend (functions/api, see docs/INTEGRATIONS.md) whether Microsoft Graph is set up.
   - Connected: every call below goes to /api/graph/... and the backend talks to Microsoft with the office's app
     registration. Nothing Microsoft-related runs in the browser.
   - Not connected (today): the same calls return the sample calendar and inbox, so every page works as a demo. */
'use strict';
const Graph = {
  connected: false,
  info: null,
  async init() {
    try {
      const r = await fetch('/api/status', { headers: { accept: 'application/json' } });
      if (r.ok) { this.info = await r.json(); this.connected = !!(this.info && this.info.graph); }
    } catch { this.connected = false; }
  },
  async api(path, opts = {}) {
    const r = await fetch('/api/graph/' + path, { method: opts.body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  },
  /* Calendar events between two dates. which: 'ag' (the AG's calendar shared with you) or 'mine'. */
  async events(which, from, to) {
    if (this.connected) {
      const cal = which === 'ag' ? DB().settings.agCalendar : '';
      const j = await this.api(`calendar?from=${from}&to=${to}&calendar=${encodeURIComponent(cal)}`);
      return j.events || [];
    }
    const s = sampleCalendar();
    return (s[which] || []).filter((e) => e.date >= from && e.date <= to).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  },
  /* Messages in your inbox matching a search, with attachment text pulled out by the backend (Word, PDF, plain text). */
  async mail(query, since) {
    if (this.connected) { const j = await this.api(`mail?q=${encodeURIComponent(query)}&since=${since || ''}`); return j.messages || []; }
    return DB().sample.inbox || [];
  },
  async sendMail(msg) {
    try { await this.api('send', { body: msg }); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
  },
  /* Add rows to a table or sheet in a shared Excel workbook (the mileage log). */
  async excelAppend(workbook, sheet, rows) {
    if (!this.connected) return { ok: false, demo: true };
    try { await this.api('excel/append', { body: { workbook, sheet, rows } }); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
  },
};
