// The Apis backend, with in-memory stand-ins for D1 and R2:   node --no-warnings --test tests/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as api from '../functions/api/[[route]].js';
import * as mid from '../functions/_middleware.js';

function d1() {
  const s = new DatabaseSync(':memory:');
  const prepare = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { const r = s.prepare(sql).get(...a); return r ? { ...r } : null; }, async all() { return { results: s.prepare(sql).all(...a).map((r) => ({ ...r })) }; }, async run() { return { meta: { changes: Number(s.prepare(sql).run(...a).changes) } }; } }; return st; };
  return { prepare, async batch(l) { for (const x of l) await x.run(); } };
}
const files = new Map(), SLIPS = { async put(k, v) { files.set(k, v); }, async get(k) { return files.has(k) ? { body: files.get(k), httpMetadata: {} } : null; } };
const env = { DB: d1(), SLIPS, DOCKET_KEY: 'k'.repeat(40) };
const DOCKET = { 'X-Docket-Key': env.DOCKET_KEY, 'X-Docket-User': encodeURIComponent('Aide@agutah.gov'), 'X-Docket-Name': encodeURIComponent('Jamie Rivera') };
let docketAide = { name: 'Jamie Rivera', email: 'jrivera@agutah.gov' }, calls = [];
globalThis.fetch = async (u, o = {}) => {
  u = String(u); calls.push({ u, body: o.body });
  if (u === 'https://deseret-docket.pages.dev/apis/aide') return new Response(JSON.stringify(docketAide));
  if (u.includes('/oauth2/')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }));
  if (u.includes('/shares/')) return new Response(JSON.stringify({ id: 'item1', parentReference: { driveId: 'drive1' } }));
  if (u.includes('/usedRange')) return new Response(JSON.stringify({ address: 'January!A1:E12' }));
  if (u.includes('graph.microsoft.com')) return new Response(null, { status: 202 });
  throw new Error('unexpected fetch ' + u);
};
const O = 'https://apis.test';
async function call(path, { method = 'GET', body, headers = {}, e = env } = {}) {
  const request = new Request(O + path, { method, headers, body });
  const route = path.replace(/^\/api\//, '').split('?')[0].split('/');
  const res = await mid.onRequest({ request, env: e, next: () => (path.startsWith('/api/') ? api.onRequest({ request, env: e, params: { route } }) : new Response('page')) });
  let j = null; try { j = await res.clone().json(); } catch {}
  return { status: res.status, j, res };
}
const json = (o, h = {}) => ({ method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'application/json', ...h } });

test('with a Docket key, Apis opens only through Docket; the public forms stay open', async () => {
  const r = await call('/'); assert.equal(r.status, 302); assert.equal(r.res.headers.get('location'), 'https://deseret-docket.pages.dev/apis/');
  assert.equal((await call('/js/teneral.js')).status, 302);
  for (const p of ['/apply', '/permission.html', '/request.html', '/js/core.js', '/css/apis.css', '/api/apply']) assert.equal((await call(p)).status, 200, p);
  assert.equal((await call('/', { headers: DOCKET })).status, 200);
  assert.equal((await call('/', { headers: { ...DOCKET, 'X-Docket-Key': 'wrong' } })).status, 302);
  for (const p of ['data', 'applications', 'permissions', 'graph/calendar']) assert.equal((await call('/api/' + p, { headers: { 'Cf-Access-Authenticated-User-Email': 'aide@agutah.gov' }, e: { ...env, APIS_ADMINS: 'aide@agutah.gov' } })).status, 403, p);
});
test('status says who is signed in and what is connected', async () => {
  assert.deepEqual((({ signedIn, store, user }) => ({ signedIn, store, user }))((await call('/api/status')).j), { signedIn: false, store: false, user: null });
  const s = (await call('/api/status', { headers: DOCKET })).j; assert.equal(s.signedIn, true); assert.equal(s.store, true); assert.equal(s.user, 'aide@agutah.gov'); assert.equal(s.graph, false);
});
test('saved data: shared, and a stale copy can’t overwrite a newer one', async () => {
  const put = (v, data) => call('/api/data', { method: 'PUT', body: JSON.stringify({ v, data }), headers: DOCKET });
  assert.deepEqual((await call('/api/data', { headers: DOCKET })).j, { v: 0, data: null });
  assert.equal((await put(0, { a: 1 })).j.v, 1);
  assert.equal((await put(1, { a: 2 })).j.v, 2);
  const stale = await put(1, { a: 'old' }); assert.equal(stale.status, 409); assert.deepEqual(stale.j.data, { a: 2 });
  assert.equal((await put(0, { a: 'first' })).status, 409);
  assert.equal((await call('/api/data', { headers: DOCKET })).j.data.a, 2);
});
test('permission forms: checked, stored, and only the coordinator reads them', async () => {
  const send = (d, pdf) => { const f = new FormData(); f.append('data', JSON.stringify(d)); f.append('pdf', new Blob([pdf]), 'x.pdf'); return call('/api/permission', { method: 'POST', body: f, headers: { 'CF-Connecting-IP': '1' } }); };
  const good = { child: 'Sam <b>', parent: 'Pat', email: 'p@example.com', photo: 'no' };
  assert.equal((await send({ ...good, photo: '' }, '%PDF-1.7')).status, 400);
  assert.equal((await send(good, '<html>')).status, 400);
  assert.equal((await send(good, '%PDF-1.7 hi')).status, 200);
  assert.equal((await call('/api/permissions')).status, 403);
  const l = (await call('/api/permissions', { headers: DOCKET })).j.permissions; assert.equal(l.length, 1); assert.equal(l[0].data.photo, 'no');
  const f = await call('/api/permissions/' + l[0].id, { headers: DOCKET }); assert.equal(f.res.headers.get('content-type'), 'application/pdf'); assert.ok(!f.res.headers.get('content-disposition').includes('<'));
});
test('event requests, and the hourly limit', async () => {
  const ok = { eventName: 'Rotary', reqName: 'Lee', reqEmail: 'l@example.com', date: '2027-02-01' };
  assert.equal((await call('/api/requests', json({ ...ok, date: 'soon' }))).status, 400);
  let last; for (let i = 0; i < 11; i++) last = await call('/api/requests', json(ok, { 'CF-Connecting-IP': '2' }));
  assert.equal(last.status, 429);
  assert.equal((await call('/api/requests', json(ok, { 'CF-Connecting-IP': '3' }))).status, 200, 'other people are not affected');
  assert.equal((await call('/api/requests', { headers: DOCKET })).j.requests.length, 11);
});
test('before setup, nothing private is open and the site still loads', async () => {
  const e = {}; assert.equal((await call('/', { e })).status, 200);
  assert.equal((await call('/api/data', { e, headers: { 'X-Docket-Key': '', 'X-Docket-User': 'x' } })).status, 403);
});

test('the aide-de-camp comes from Deseret Docket, for the public forms too', async () => {
  assert.deepEqual((await call('/api/status', { headers: DOCKET })).j.aide, { name: 'Jamie Rivera', email: 'aide@agutah.gov' });
  assert.equal((await call('/api/status', { headers: { 'X-Docket-User': 'evil@example.com', 'X-Docket-Name': 'Evil' } })).j.aide.name, 'Jamie Rivera', 'a visitor can’t name themselves');
});
test('applications: no upload, and the answers are kept', async () => {
  const f = new FormData(); f.append('data', JSON.stringify({ firstName: 'A', lastName: 'B', email: 'a@x.org', parentEmail: 'p@x.org', agree: true, grade: 'Other', gradeOther: 'Homeschool', slip: { name: 'x' } })); f.append('slip', new Blob(['x']), 'x.pdf');
  assert.equal((await call('/api/apply', { method: 'POST', body: f, headers: { 'CF-Connecting-IP': '9' } })).status, 200);
  const a = (await call('/api/applications', { headers: DOCKET })).j.applications[0]; assert.equal(a.data.gradeOther, 'Homeschool'); assert.equal(a.data.slip, null);
});
test('Microsoft 365: sends from the aide’s own mailbox, and writes to the workbook by its Share link', async () => {
  const e = { ...env, MS_TENANT_ID: 't', MS_CLIENT_ID: 'c', MS_CLIENT_SECRET: 's' };
  assert.equal((await call('/api/status', { headers: DOCKET, e })).j.graph, true); assert.equal((await call('/api/status', { e })).j.graph, false);
  calls = []; assert.equal((await call('/api/graph/send', { ...json({ to: ['x@x.org'], subject: 's', html: '<p>h</p>' }, DOCKET), e })).status, 200);
  assert.ok(calls.some((c) => c.u.includes('/users/aide%40agutah.gov/sendMail')));
  calls = []; const add = (url) => call('/api/graph/excel/append', { ...json({ sheet: 'January', rows: [['1/2/2027', 'House', 'Lehi', 'Lunch', 20]], url }, DOCKET), e });
  assert.equal((await add('https://agutah.sharepoint.com/:x:/s/ag/abc')).j.range, 'A13:E13');
  assert.ok(calls.some((c) => c.u.includes('/drives/drive1/items/item1/workbook/worksheets'))); assert.ok(calls.some((c) => /\/shares\/u![\w-]+\/driveItem/.test(c.u)));
  assert.equal((await add('https://evil.example/x')).status, 500);
});
