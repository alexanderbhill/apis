// Who is asking? Two ways to be the coordinator:
//
//   1. Through Deseret Docket (the usual way). Docket checks that the person's role is "Admin with Apis", then passes the
//      request along with X-Docket-Key and X-Docket-User. The key is a long random string saved in both projects:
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
