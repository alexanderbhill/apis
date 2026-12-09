// Apis backend (Cloudflare Pages Functions).
//
//   GET  /api/status                 is Microsoft 365 connected for this person?
//   POST /api/apply                  public: the AGSAC application form (stores in D1, slip in R2)
//   GET  /api/applications           coordinator only: submitted applications
//   GET  /api/slip/:id               coordinator only: download a permission slip
//   GET  /api/graph/calendar         coordinator only: calendar events
//   GET  /api/graph/mail             coordinator only: inbox search with attachment text
//   POST /api/graph/send             coordinator only: send from the coordinator's mailbox
//   POST /api/graph/events           coordinator only: put an event made in Apis on the AG's calendar or yours
//   POST /api/graph/excel/append     coordinator only: add rows to the mileage workbook
//
// "Coordinator only" means the request came through Cloudflare Access (or the office's single sign-on in front of
// the intranet) with an email listed in APIS_ADMINS. With no APIS_ADMINS set, those routes stay closed.
import { graphReady, calendarEvents, searchMail, sendMail, excelAppend, createEvent } from '../lib/graph.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const who = (req) => (req.headers.get('Cf-Access-Authenticated-User-Email') || '').toLowerCase();
const isAdmin = (req, env) => { const list = String(env.APIS_ADMINS || '').toLowerCase().split(/[,;\s]+/).filter(Boolean); return list.length > 0 && list.includes(who(req)); };
const ymdOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

async function ensureTables(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', data TEXT NOT NULL, slip_key TEXT, slip_name TEXT, ip TEXT)`).run();
}

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url);
  const route = (params.route || []).join('/');
  try {
    if (route === 'status') return json({ backend: true, graph: graphReady(env) && isAdmin(request, env), user: who(request) || null });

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

    // everything below is the coordinator's
    if (!isAdmin(request, env)) return json({ error: 'Sign in as the coordinator to use this.' }, 403);

    if (route === 'applications') {
      if (!env.DB) return json({ applications: [] });
      await ensureTables(env);
      const r = await env.DB.prepare('SELECT id, submitted, status, data FROM applications ORDER BY submitted DESC LIMIT 1000').all();
      return json({ applications: (r.results || []).map((x) => ({ id: x.id, submitted: x.submitted, status: x.status, data: JSON.parse(x.data) })) });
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
