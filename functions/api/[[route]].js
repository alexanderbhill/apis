// Apis backend (Cloudflare Pages Functions).
//
//   GET  /api/status                 what's connected, and is this the coordinator?
//   POST /api/apply                  public: the council application (D1, slip in R2)     GET: is the window open?
//   POST /api/permission             public: a signed parent permission form (D1, PDF in R2)
//   POST /api/requests               public: a request for the Attorney General
//   GET  /api/applications, /api/slip/:id, /api/permissions, /api/permissions/:id, /api/requests     coordinator
//   GET/PUT /api/data                coordinator: everything typed into Apis, shared by every computer
//   GET  /api/graph/calendar, /api/graph/mail                                                         coordinator
//   POST /api/graph/send, /api/graph/events, /api/graph/excel/append                                  coordinator
//
// "Coordinator" is decided in lib/who.js.
import { who } from '../lib/who.js';
import { graphReady, calendarEvents, searchMail, sendMail, excelAppend, createEvent } from '../lib/graph.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const isAdmin = (req, env) => !!who(req, env);
const ymdOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

let ready = false;
async function ensureTables(env) {
  if (ready) return;
  await env.DB.batch([
    "CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', data TEXT NOT NULL, slip_key TEXT, slip_name TEXT, ip TEXT)",
    'CREATE TABLE IF NOT EXISTS permissions (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, data TEXT NOT NULL, pdf_key TEXT)',
    'CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS store (k TEXT PRIMARY KEY, v INTEGER NOT NULL, data TEXT NOT NULL, by TEXT, at TEXT)',
    'CREATE TABLE IF NOT EXISTS sent (who TEXT NOT NULL, at INTEGER NOT NULL)',
  ].map((q) => env.DB.prepare(q)));
  ready = true;
}
const localDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Public forms: at most 10 an hour from one address, so a script can't fill the database.
async function tooMany(env, request) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apis|' + (request.headers.get('CF-Connecting-IP') || '')));
  const id = [...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join(''), t = Date.now();
  await env.DB.prepare('DELETE FROM sent WHERE at < ?').bind(t - 36e5).run();
  if (((await env.DB.prepare('SELECT COUNT(*) AS n FROM sent WHERE who = ?').bind(id).first()) || {}).n >= 10) return true;
  await env.DB.prepare('INSERT INTO sent (who, at) VALUES (?, ?)').bind(id, t).run();
  return false;
}

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url);
  const route = (params.route || []).join('/');
  try {
    if (route === 'status') { const me = who(request, env); return json({ backend: true, signedIn: !!me, graph: graphReady(env) && !!me, store: !!env.DB && !!me, files: !!env.SLIPS, publicUrl: env.PUBLIC_URL || '', user: me || null }); }

    if (route === 'apply' && request.method === 'GET') { // is the application window open? APPLY_OPENS / APPLY_CLOSES as YYYY-MM-DD
      const t = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
      const opens = env.APPLY_OPENS || '', closes = env.APPLY_CLOSES || '';
      return json({ open: (!opens || t >= opens) && (!closes || t <= closes), opens, closes });
    }
    if (route === 'apply' && request.method === 'POST') {
      if (!env.DB) return json({ error: 'The application database is not set up yet.' }, 503);
      const form = await request.formData();
      let data; try { data = JSON.parse(form.get('data') || '{}'); } catch { return json({ error: 'Bad form' }, 400); }
      if (!data.firstName || !data.lastName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email || '') || !data.agree || !data.parentEmail) return json({ error: 'Please fill in the required fields.' }, 400);
      { const t = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' }); if ((env.APPLY_OPENS && t < env.APPLY_OPENS) || (env.APPLY_CLOSES && t > env.APPLY_CLOSES)) return json({ error: 'Applications are closed.' }, 403); }
      if (JSON.stringify(data).length > 20000) return json({ error: 'Too long' }, 413);
      await ensureTables(env);
      if (await tooMany(env, request)) return json({ error: 'Too many forms were sent from here. Try again in an hour.' }, 429);
      const id = crypto.randomUUID();
      let slipKey = null, slipName = null;
      const slip = form.get('slip');
      if (slip && typeof slip === 'object' && slip.size) {
        if (slip.size > 10 * 1024 * 1024) return json({ error: 'The permission slip must be under 10 MB.' }, 413);
        if (!env.SLIPS) return json({ error: 'File storage is not set up yet.' }, 503);
        slipName = String(slip.name || 'permission-slip').slice(0, 120);
        slipKey = `slips/${id}/${slipName.replace(/[^\w.\- ]/g, '_')}`;
        await env.SLIPS.put(slipKey, slip.stream(), { httpMetadata: { contentType: slip.type || 'application/octet-stream' } });
        data.slip = { name: slipName };
      } else data.slip = null;
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
      await env.DB.prepare('INSERT INTO applications (id, submitted, status, data, slip_key, slip_name, ip) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, today, 'pending', JSON.stringify(data), slipKey, slipName, request.headers.get('CF-Connecting-IP') || '').run();
      return json({ ok: true });
    }

    if (route === 'permission' && request.method === 'POST') {
      if (!env.DB || !env.SLIPS) return json({ error: 'File storage is not set up yet.' }, 503);
      const form = await request.formData();
      let d; try { d = JSON.parse(form.get('data') || '{}'); } catch { return json({ error: 'Bad form' }, 400); }
      const pdf = form.get('pdf'), t = (v, n) => String(v || '').trim().slice(0, n);
      const data = { child: t(d.child, 120), parent: t(d.parent, 120), email: t(d.email, 160), photo: d.photo === 'yes' ? 'yes' : 'no', signedAt: new Date().toISOString() };
      if (!data.child || !data.parent || !EMAIL.test(data.email) || !['yes', 'no'].includes(d.photo) || !pdf || typeof pdf !== 'object') return json({ error: 'Please fill in the required fields.' }, 400);
      if (pdf.size > 10 * 1024 * 1024) return json({ error: 'That form is too large.' }, 413);
      const bytes = await pdf.arrayBuffer();
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') return json({ error: 'That isn’t a PDF.' }, 400);
      await ensureTables(env);
      if (await tooMany(env, request)) return json({ error: 'Too many forms were sent from here. Try again in an hour.' }, 429);
      const id = crypto.randomUUID(), key = `permissions/${id}.pdf`;
      await env.SLIPS.put(key, bytes, { httpMetadata: { contentType: 'application/pdf' } });
      await env.DB.prepare('INSERT INTO permissions (id, submitted, data, pdf_key) VALUES (?, ?, ?, ?)').bind(id, localDay(), JSON.stringify(data), key).run();
      return json({ ok: true });
    }
    if (route === 'requests' && request.method === 'POST') {
      if (!env.DB) return json({ error: 'The database is not set up yet.' }, 503);
      const raw = await request.text(); if (raw.length > 30000) return json({ error: 'Too long' }, 413);
      let d; try { d = JSON.parse(raw); } catch { return json({ error: 'Bad form' }, 400); }
      if (!d || typeof d !== 'object' || !d.eventName || !d.reqName || !EMAIL.test(d.reqEmail || '') || !ymdOk(d.date)) return json({ error: 'Please fill in the required fields.' }, 400);
      await ensureTables(env);
      if (await tooMany(env, request)) return json({ error: 'Too many requests were sent from here. Try again in an hour.' }, 429);
      await env.DB.prepare('INSERT INTO requests (id, submitted, data) VALUES (?, ?, ?)').bind(crypto.randomUUID(), localDay(), JSON.stringify(d)).run();
      return json({ ok: true });
    }

    // everything below is the coordinator's
    if (!isAdmin(request, env)) return json({ error: 'Sign in as the coordinator to use this.' }, 403);

    if (route === 'applications') {
      if (!env.DB) return json({ applications: [] });
      await ensureTables(env);
      const r = await env.DB.prepare('SELECT id, submitted, status, data FROM applications ORDER BY submitted DESC LIMIT 1000').all();
      return json({ applications: (r.results || []).map((x) => ({ id: x.id, submitted: x.submitted, status: x.status, data: JSON.parse(x.data) })) });
    }
    if (route === 'permissions' || route === 'requests') {
      if (!env.DB) return json({ [route]: [] });
      await ensureTables(env);
      const r = await env.DB.prepare(`SELECT id, submitted, data FROM ${route} ORDER BY submitted DESC LIMIT 1000`).all(); // route is one of the two names above
      return json({ [route]: (r.results || []).map((x) => ({ id: x.id, submitted: x.submitted, status: 'new', data: JSON.parse(x.data) })) });
    }
    if (route.startsWith('permissions/')) {
      const row = env.DB && env.SLIPS && await env.DB.prepare('SELECT pdf_key, data FROM permissions WHERE id = ?').bind(route.slice(12)).first();
      const obj = row && await env.SLIPS.get(row.pdf_key);
      if (!obj) return json({ error: 'No form' }, 404);
      return new Response(obj.body, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="Permission form - ${JSON.parse(row.data).child.replace(/[^\w .-]/g, '')}.pdf"` } });
    }
    // Everything typed into Apis, as one document. A save names the version it started from, so two windows can't erase
    // each other's work: the second one gets the newer copy back instead.
    if (route === 'data') {
      if (!env.DB) return json({ error: 'The database is not set up yet.' }, 503);
      await ensureTables(env);
      const cur = await env.DB.prepare("SELECT v, data, by, at FROM store WHERE k = 'apis'").first();
      if (request.method === 'GET') return json(cur ? { v: cur.v, data: JSON.parse(cur.data), by: cur.by, at: cur.at } : { v: 0, data: null });
      if (request.method !== 'PUT') return json({ error: 'Not found' }, 404);
      const b = await request.json(), text = JSON.stringify(b.data || null);
      if (!b.data || typeof b.data !== 'object') return json({ error: 'Nothing to save' }, 400);
      if (text.length > 1.8e6) return json({ error: 'Apis is holding too much to save. Export a backup and remove old records.' }, 413);
      const v = Number(b.v) || 0, args = [text, who(request, env), new Date().toISOString()];
      const r = v === 0 ? await env.DB.prepare("INSERT INTO store (k, v, data, by, at) VALUES ('apis', 1, ?, ?, ?) ON CONFLICT(k) DO NOTHING").bind(...args).run()
        : await env.DB.prepare("UPDATE store SET v = v + 1, data = ?, by = ?, at = ? WHERE k = 'apis' AND v = ?").bind(...args, v).run();
      if (!r.meta.changes) return json({ error: 'changed', v: cur ? cur.v : 0, data: cur ? JSON.parse(cur.data) : null }, 409);
      return json({ ok: true, v: v + 1 });
    }
    if (route.startsWith('slip/')) {
      const row = await env.DB.prepare('SELECT slip_key, slip_name FROM applications WHERE id = ?').bind(route.slice(5)).first();
      if (!row?.slip_key) return json({ error: 'No slip' }, 404);
      const obj = await env.SLIPS.get(row.slip_key);
      if (!obj) return json({ error: 'No slip' }, 404);
      return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'content-disposition': `attachment; filename="${row.slip_name.replace(/"/g, '')}"` } });
    }

    if (route.startsWith('graph/')) {
      if (!graphReady(env)) return json({ error: 'Microsoft 365 is not connected yet.' }, 503);
      const what = route.slice(6);
      if (what === 'calendar') {
        const from = url.searchParams.get('from'), to = url.searchParams.get('to');
        if (!ymdOk(from) || !ymdOk(to)) return json({ error: 'from and to must be YYYY-MM-DD' }, 400);
        return json({ events: await calendarEvents(env, from, to, url.searchParams.get('calendar') || '') });
      }
      if (what === 'mail') return json({ messages: await searchMail(env, url.searchParams.get('q') || 'legacy project', url.searchParams.get('since') || '') });
      if (what === 'events' && request.method === 'POST') {
        const b = await request.json();
        if (!b.subject || !ymdOk(b.date) || !/^\d{2}:\d{2}$/.test(b.start || '')) return json({ error: 'A title, date and start time are needed.' }, 400);
        return json({ ok: true, ...(await createEvent(env, b)) });
      }
      if (what === 'send' && request.method === 'POST') { await sendMail(env, await request.json()); return json({ ok: true }); }
      if (what === 'excel/append' && request.method === 'POST') { const b = await request.json(); return json({ ok: true, ...(await excelAppend(env, b.sheet, b.rows)) }); }
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}
