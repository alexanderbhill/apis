// Microsoft Graph for Apis (app-only, client credentials). Turned on when MS_TENANT_ID, MS_CLIENT_ID
// and MS_CLIENT_SECRET are set. MS_MAILBOX is the signed-in aide-de-camp's own mailbox unless it is set. See docs/IT-HANDOFF.md for the permissions IT grants.
const G = 'https://graph.microsoft.com/v1.0';
let cached = { token: '', exp: 0 };

export const graphReady = (env) => !!(env.MS_TENANT_ID && env.MS_CLIENT_ID && env.MS_CLIENT_SECRET && env.MS_MAILBOX);

async function token(env) {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token;
  const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(env.MS_TENANT_ID)}/oauth2/v2.0/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.MS_CLIENT_ID, client_secret: env.MS_CLIENT_SECRET, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Microsoft sign-in failed: ' + (j.error_description || j.error));
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}
export async function g(env, path, opts = {}) {
  const r = await fetch(path.startsWith('http') ? path : G + path, {
    method: opts.method || 'GET',
    headers: { authorization: `Bearer ${await token(env)}`, 'content-type': 'application/json', Prefer: 'outlook.timezone="America/Denver"', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (r.status === 202 || r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Graph ${r.status}`);
  return j;
}
const u = (s) => encodeURIComponent(s);

// Calendar events between two dates, mapped to what the site uses.
// calendar = the AG's calendar: read from MS_AG_MAILBOX (the AG's mailbox) when set, else from your own calendars by name.
export async function calendarEvents(env, from, to, calendar) {
  const range = `startDateTime=${from}T00:00:00&endDateTime=${to}T23:59:59&$top=200&$orderby=start/dateTime`;
  const sel = '$select=id,subject,start,end,location,attendees,bodyPreview,categories,isCancelled,organizer,onlineMeeting';
  let path = `/users/${u(env.MS_MAILBOX)}/calendarView?${range}&${sel}`;
  if (calendar) {
    if (env.MS_AG_MAILBOX) path = `/users/${u(env.MS_AG_MAILBOX)}/calendarView?${range}&${sel}`;
    else {
      const cals = await g(env, `/users/${u(env.MS_MAILBOX)}/calendars?$select=id,name&$top=100`);
      const c = (cals.value || []).find((x) => x.name.toLowerCase().includes(calendar.toLowerCase()));
      if (c) path = `/users/${u(env.MS_MAILBOX)}/calendars/${c.id}/calendarView?${range}&${sel}`;
    }
  }
  const out = [];
  let next = path;
  while (next && out.length < 1000) {
    const j = await g(env, next);
    out.push(...(j.value || []));
    next = j['@odata.nextLink'];
  }
  return out.filter((e) => !e.isCancelled).map((e) => ({
    id: e.id, subject: e.subject || '(no title)',
    date: e.start.dateTime.slice(0, 10), start: e.start.dateTime.slice(11, 16), end: e.end.dateTime.slice(11, 16),
    location: e.location?.displayName || '', joinUrl: zoomIn(`${e.location?.displayName || ''}\n${e.bodyPreview || ''}`) || e.onlineMeeting?.joinUrl || '', body: e.bodyPreview || '', categories: e.categories || [],
    attendees: (e.attendees || []).map((a) => ({ name: a.emailAddress?.name || a.emailAddress?.address, email: a.emailAddress?.address })),
  }));
}

const zoomIn = (t) => (t.match(/https:\/\/[\w.-]*zoom(?:gov)?\.(?:us|com)\/[^\s<>")]+/i) || [''])[0]; // a Zoom link typed in the event

// Messages matching a search, with the text of the first Word or text attachment.
export async function searchMail(env, q, since) {
  const j = await g(env, `/users/${u(env.MS_MAILBOX)}/messages?$search="${q.replace(/"/g, '')}"&$top=50&$select=id,subject,from,receivedDateTime,body,hasAttachments`, { headers: { ConsistencyLevel: 'eventual' } });
  const out = [];
  for (const m of j.value || []) {
    const date = m.receivedDateTime.slice(0, 10);
    if (since && date < since) continue;
    const msg = { id: m.id, from: m.from?.emailAddress?.address || '', fromName: m.from?.emailAddress?.name || '', subject: m.subject || '', date, body: htmlToText(m.body?.content || ''), attachment: null };
    if (m.hasAttachments) {
      const a = await g(env, `/users/${u(env.MS_MAILBOX)}/messages/${m.id}/attachments?$select=id,name,contentType,size`);
      const f = (a.value || []).find((x) => /\.(docx|txt|pdf)$/i.test(x.name) && x.size < 8e6);
      if (f) {
        const full = await g(env, `/users/${u(env.MS_MAILBOX)}/messages/${m.id}/attachments/${f.id}`);
        const bytes = Uint8Array.from(atob(full.contentBytes || ''), (c) => c.charCodeAt(0));
        let text = '';
        if (/\.txt$/i.test(f.name)) text = new TextDecoder().decode(bytes);
        else if (/\.docx$/i.test(f.name)) text = await docxText(bytes);
        else text = '(PDF attached: open it in Outlook to read. Text from PDFs comes in a later version.)';
        msg.attachment = { name: f.name, text };
      }
    }
    out.push(msg);
  }
  return out;
}
// Create an event that was made in Apis on the AG's calendar (MS_AG_MAILBOX) or the coordinator's (MS_MAILBOX).
export async function createEvent(env, e) {
  const box = e.calendar === 'mine' || !env.MS_AG_MAILBOX ? env.MS_MAILBOX : env.MS_AG_MAILBOX;
  const end = e.end || (() => { const [h, m] = (e.start || '09:00').split(':').map(Number); return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; })();
  const body = {
    subject: e.subject, body: { contentType: 'Text', content: e.body || '' },
    start: { dateTime: `${e.date}T${e.start || '09:00'}:00`, timeZone: 'America/Denver' }, end: { dateTime: `${e.date}T${end}:00`, timeZone: 'America/Denver' },
    location: { displayName: e.location || '' },
    attendees: (e.attendees || []).filter((a) => a.email).map((a) => ({ emailAddress: { address: a.email, name: a.name || a.email }, type: 'required' })),
  };
  const j = await g(env, `/users/${u(box)}/events`, { method: 'POST', body });
  return { id: j.id, webLink: j.webLink };
}
export async function sendMail(env, m) {
  const rcp = (list) => (list || []).filter(Boolean).map((address) => ({ emailAddress: { address } }));
  await g(env, `/users/${u(env.MS_MAILBOX)}/sendMail`, { method: 'POST', body: { message: { subject: m.subject || '', body: { contentType: m.html ? 'HTML' : 'Text', content: m.html || m.body || '' }, toRecipients: rcp(m.to), ccRecipients: rcp(m.cc), bccRecipients: rcp(m.bcc) }, saveToSentItems: true } });
}

// Which workbook: the SharePoint Share link saved in Apiary (like Deseret Docket's shared workbooks), or else the
// MS_MILEAGE_DRIVE_ID and MS_MILEAGE_ITEM_ID settings.
export const SHARE_LINK = /^https:\/\/([a-z0-9-]+\.)*(sharepoint\.com|onedrive\.live\.com|1drv\.ms|office\.com)\//i;
async function workbook(env, url) {
  if (url) {
    if (!SHARE_LINK.test(url)) throw new Error('The mileage workbook needs its Share link from SharePoint.');
    const id = 'u!' + btoa(String.fromCharCode(...new TextEncoder().encode(url))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
    const f = await g(env, `/shares/${id}/driveItem?$select=id,parentReference`);
    return `/drives/${u(f.parentReference.driveId)}/items/${u(f.id)}`;
  }
  if (!env.MS_MILEAGE_DRIVE_ID || !env.MS_MILEAGE_ITEM_ID) throw new Error('Add the mileage workbook’s Share link in Apiary → Settings.');
  return `/drives/${u(env.MS_MILEAGE_DRIVE_ID)}/items/${u(env.MS_MILEAGE_ITEM_ID)}`;
}
// Append rows under the last used row of a worksheet in the shared mileage workbook.
export async function excelAppend(env, sheet, rows, url) {
  const wb = `${await workbook(env, url)}/workbook/worksheets('${u(sheet)}')`;
  const used = await g(env, `${wb}/usedRange(valuesOnly=true)?$select=address,rowCount`);
  const lastRow = +(used.address || 'A0').split('!').pop().split(':').pop().replace(/[A-Z]/g, '') || 0;
  const start = lastRow + 1, end = start + rows.length - 1;
  const col = String.fromCharCode(64 + Math.max(...rows.map((r) => r.length)));
  await g(env, `${wb}/range(address='A${start}:${col}${end}')`, { method: 'PATCH', body: { values: rows } });
  return { range: `A${start}:${col}${end}` };
}

const htmlToText = (h) => h.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
// Pull the text out of a .docx (a zip with word/document.xml inside) without any libraries.
async function docxText(bytes) {
  const dv = new DataView(bytes.buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return '';
  let p = dv.getUint32(eocd + 16, true);
  const n = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.slice(p + 46, p + 46 + nlen));
    if (name === 'word/document.xml') {
      const lnl = dv.getUint16(off + 26, true), lel = dv.getUint16(off + 28, true);
      const data = bytes.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
      const xml = method === 0 ? new TextDecoder().decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
    }
    p += 46 + nlen + elen + clen;
  }
  return '';
}
