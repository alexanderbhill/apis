// Cloudflare Pages Function: GET /api/maps/miles?from=…&to=…  →  { miles, minutes }
// Driving distance from the Google Maps Routes API. The key lives in a Cloudflare secret named GOOGLE_MAPS_KEY
// (Workers & Pages → the Apis project → Settings → Variables and Secrets) and never reaches the browser.
// GET /api/maps/miles?ping=1 tells Swarm whether the key is set.
import { who } from '../../lib/who.js';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const waypoint = (s) => {
  const m = String(s).match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return m ? { location: { latLng: { latitude: +m[1], longitude: +m[2] } } } : { address: String(s) };
};
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  if (!who(request, env)) return json({ error: 'Sign in as the coordinator to use this.' }, 403); // each lookup costs money
  if (u.searchParams.has('ping')) return json({ ok: !!env.GOOGLE_MAPS_KEY });
  if (!env.GOOGLE_MAPS_KEY) return json({ error: 'GOOGLE_MAPS_KEY is not set' }, 503);
  const from = u.searchParams.get('from'), to = u.searchParams.get('to');
  if (!from || !to || from.length > 300 || to.length > 300) return json({ error: 'from and to are required' }, 400);
  const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_MAPS_KEY, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration' },
    body: JSON.stringify({ origin: waypoint(from), destination: waypoint(to), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE', units: 'IMPERIAL' }),
  });
  const j = await r.json().catch(() => ({}));
  const route = j.routes && j.routes[0];
  if (!r.ok || !route) return json({ error: (j.error && j.error.message) || 'no route found' }, 502);
  return json({ miles: route.distanceMeters / 1609.344, minutes: Math.round(parseInt(route.duration, 10) / 60) });
}
