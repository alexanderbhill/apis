// Who is asking? Two ways to be the coordinator:
//
//   1. Through Deseret Docket (the usual way). Docket checks that the person has the Aide-de-camp position, then passes the
//      request along with X-Docket-Key, X-Docket-User (their work email) and X-Docket-Name. The key is a long random string saved in both projects:
//      DOCKET_KEY here, APIS_KEY in Deseret Docket.
//   2. Cloudflare Access in front of this site, with the person's email listed in APIS_ADMINS. Only used when DOCKET_KEY
//      isn't set, and only safe when Access really is in front: without it, anyone can send that header.
//
// With neither set up, nobody is, and every coordinator route stays closed.
const same = (a, b) => { const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b); let d = x.length ^ y.length; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i % (y.length || 1)]; return d === 0; };
export function who(req, env) {
  if (env.DOCKET_KEY) {
    if (!same(req.headers.get('X-Docket-Key') || '', env.DOCKET_KEY)) return '';
    try { return decodeURIComponent(req.headers.get('X-Docket-User') || '').toLowerCase().slice(0, 120) || 'docket'; } catch { return 'docket'; }
  }
  const email = (req.headers.get('Cf-Access-Authenticated-User-Email') || '').toLowerCase();
  const list = String(env.APIS_ADMINS || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  return email && list.includes(email) ? email : '';
}

// The aide-de-camp's name and work email. They come from Deseret Docket (Admin → Edit → Section → Aide-de-camp), which gets
// them from the person's Microsoft sign-in, so the forms and emails follow whoever has the position. Nothing is typed in here.
let last = { at: 0, aide: { name: '', email: '' } };
export async function aideOf(req, env) {
  const email = who(req, env);
  if (env.DOCKET_KEY && /@/.test(email)) {
    let name = ''; try { name = decodeURIComponent(req.headers.get('X-Docket-Name') || '').slice(0, 120); } catch { /* leave it blank */ }
    if (name) return (last = { at: Date.now(), aide: { name, email } }).aide;
  }
  if (Date.now() - last.at < 60e3) return last.aide;
  try {
    const r = await fetch(`${String(env.DOCKET_URL || 'https://deseret-docket.pages.dev').replace(/\/+$/, '')}/apis/aide`, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(4000) });
    const j = r.ok ? await r.json() : null;
    if (j && typeof j === 'object') last = { at: Date.now(), aide: { name: String(j.name || '').slice(0, 120), email: String(j.email || '').slice(0, 160) } };
  } catch { /* Docket isn't answering: keep the last answer */ }
  return last.aide;
}
// Email goes out from the aide-de-camp's own mailbox, unless MS_MAILBOX names another one.
export const withMailbox = (req, env) => { const me = who(req, env); return env.MS_MAILBOX || !/@/.test(me) ? env : { ...env, MS_MAILBOX: me }; };
