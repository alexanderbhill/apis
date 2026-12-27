// Once DOCKET_KEY is set, Apis opens only through Deseret Docket. The three public forms (council application, parent
// permission form, event request) and the files they load stay open to everyone. Until then, nothing changes.
import { who } from './lib/who.js';

const PUBLIC = /^\/(?:(?:apply|permission|request)(?:\.html)?|css\/.*|brand\/.*|forms\/.*|js\/(?:brand|core|data|counties|form|graph|request-form|permission)\.js|robots\.txt|favicon\.ico|api\/(?:apply|permission|requests|status))$/;

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (env.DOCKET_KEY && !PUBLIC.test(url.pathname) && !who(request, env)) {
    if (url.pathname.startsWith('/api/')) return new Response(JSON.stringify({ error: 'Open Apis from Deseret Docket.' }), { status: 403, headers: { 'content-type': 'application/json' } });
    return Response.redirect(`${String(env.DOCKET_URL || 'https://deseret-docket.pages.dev').replace(/\/+$/, '')}/apis/`, 302);
  }
  return next();
}
