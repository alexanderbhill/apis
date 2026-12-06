/* Swarm: vehicles, and the mileage log built from the AG's calendar. */
'use strict';
const SW = () => DB().swarm;
const HOME = 'House (Cottonwood Heights)', CAPITOL = 'Utah State Capitol', AIRPORT = 'Salt Lake City International Airport';
const allPlaces = () => Object.assign({}, PLACES, Object.fromEntries(Object.entries(SW().places).map(([k, v]) => [k, [v.lat, v.lng, v.aliases || []]])));
function resolvePlace(loc) {
  if (!loc) return null;
  const t = loc.toLowerCase(); let best = null, len = 0;
  for (const [name, [, , al]] of Object.entries(allPlaces())) for (const a of [name.toLowerCase(), ...al]) if (a && t.includes(a) && a.length > len) { best = name; len = a.length; }
  return best;
}
const legKey = (a, b) => [a, b].sort().join(' | ');
function hav(a, b) { const R = 3958.8, r = (x) => x * Math.PI / 180; const [la1, lo1] = a, [la2, lo2] = b; const h = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function miles(a, b) { // a, b: place names or raw locations
  const o = SW().overrides[legKey(a, b)]; if (o != null) return { mi: +o, how: 'yours' };
  const P = allPlaces(); if (P[a] && P[b]) return { mi: Math.round(hav(P[a], P[b]) * 1.2 * 10) / 10, how: 'estimate' };
  return { mi: null, how: 'unknown' };
}
function excluded(a, b) {
  const k = legKey(a, b);
  if (k === legKey(HOME, CAPITOL)) return "House ↔ Capitol is the AG's commute";
  if (k === legKey(HOME, AIRPORT)) return 'House ↔ airport is not counted';
  if (a === b) return 'Same place';
  return '';
}
const drives = (e) => { const o = SW().drive?.[e.id]; if (o != null) return o; return !!e.location && !VIRTUAL.test(e.location); };
/* The rules: each driving day starts at the House unless an earlier event that day says otherwise, goes event to event,
   and returns to the House. Every leg counts (there and back) except House↔Capitol and House↔airport. */
function buildLegs(events) {
  const byDay = {};
  for (const e of events.filter(drives)) (byDay[e.date] = byDay[e.date] || []).push(e);
  const legs = [];
  for (const [date, evs] of Object.entries(byDay).sort()) {
    evs.sort((a, b) => a.start.localeCompare(b.start));
    let prev = HOME, prevLabel = DB().settings.homeLabel;
    for (const e of evs) {
      const place = resolvePlace(e.location) || e.location;
      const label = place === HOME ? DB().settings.homeLabel : shortLoc(e.location, place);
      legs.push(mkLeg(date, prev, prevLabel, place, label, e.subject, e));
      prev = place; prevLabel = label;
    }
    if (prev !== HOME) legs.push(mkLeg(date, prev, prevLabel, HOME, DB().settings.homeLabel, 'Return to ' + DB().settings.homeLabel, null));
  }
  return legs;
}
const shortLoc = (loc, place) => PLACES[place] || SW().places[place] ? place : loc.split(',').slice(0, 2).join(',');
function mkLeg(date, a, aLabel, b, bLabel, purpose, ev) {
  const m = miles(a, b), why = excluded(a, b);
  const key = `${date}|${a}|${b}|${purpose}`;
  return { key, date, from: a, fromLabel: aLabel, to: b, toLabel: bLabel, purpose, ev, mi: m.mi, how: m.how, why, logged: SW().logged.includes(key) };
}

PAGES.swarm = {
  title: 'Swarm',
  render(el) {
    const st = subtabs('swarm', [['mileage', 'Mileage log'], ['vehicles', 'Vehicles', dueItems().length || '', dueItems().length > 0], ['places', 'Places']], 'mileage');
    el.innerHTML = phead('swarm', `<span class="mark navyback" style="display:inline-flex;color:#e9d8a6;padding:12px">${ICON.swarm.replace(/20/g, '32')}</span>`, 'Swarm', `Everything about the car: registration, service and what's due, plus the mileage log. Swarm reads the AG's calendar, works out each driving day with your rules, and adds the trips to the shared <b>${esc(DB().settings.mileageWorkbook)}</b> workbook.`) + st.html + '<div id="sw-body"></div>';
    SWP[st.cur]($('#sw-body', el));
  },
};
const SWP = {};
SWP.mileage = async (el) => {
  const mon = UI.swMonth || today().slice(0, 7);
  const [y, m] = mon.split('-').map(Number);
  const from = `${mon}-01`, to = ymd(new Date(y, m, 0));
  const monthName = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  el.innerHTML = '<p class="muted">Reading the AG’s calendar…</p>';
  const evs = await Graph.events('ag', from, to);
  const legs = buildLegs(evs.filter((e) => e.date <= today()));
  const counted = legs.filter((l) => !l.why), total = counted.reduce((s, l) => s + (l.mi || 0), 0), unknown = counted.filter((l) => l.mi == null).length;
  const toLog = counted.filter((l) => !l.logged && l.mi != null);
  const cols = DB().settings.mileageColumns.split(',').map((c) => c.trim());
  el.innerHTML = `<div class="filters"><div class="field"><label for="sw-m">Month</label><input id="sw-m" type="month" value="${mon}" style="width:200px"></div>
     <button class="btn primary" id="sw-add" ${toLog.length && !unknown ? '' : 'disabled'}>Add ${plural(toLog.length, 'trip')} to the ${esc(monthName)} sheet</button><button class="btn" id="sw-copy" ${toLog.length ? '' : 'disabled'}>Copy rows for Excel</button><button class="btn" id="sw-csv">Download CSV</button></div>
    <div class="grid4" style="margin-bottom:18px"><div class="stat"><b>${total.toFixed(1)}</b><span>miles counted in ${esc(monthName)}</span></div><div class="stat"><b>${counted.length}</b><span>legs counted</span></div><div class="stat"><b>${legs.length - counted.length}</b><span>legs left out by rule</span></div><div class="stat ${unknown ? 'warn' : ''}"><b>${unknown}</b><span>need miles from you</span></div></div>
    <details class="card tight"><summary><b>The rules Swarm follows</b></summary><ul class="small"><li>Uses the <b>${esc(DB().settings.agCalendar)}</b> calendar in your Outlook, not your personal calendar.</li><li>If nothing comes before an event that day, the trip starts at the AG’s house in Cottonwood Heights, written as “${esc(DB().settings.homeLabel)}”.</li><li>Goes event to event in time order, then back to the house: there and back both count.</li><li>Never counts House ↔ Capitol or House ↔ airport.</li><li>Leaves out Teams, Zoom and phone meetings. Untick any event the AG didn’t drive to.</li><li>Miles are estimates until a maps service is connected; type over any number and Swarm remembers it for that pair of places.</li></ul></details>
    ${legs.length ? Object.entries(legs.reduce((a, l) => ((a[l.date] = a[l.date] || []).push(l), a), {})).map(([d, ls]) => `<div class="card tight"><h3>${esc(fmtLong(d))}</h3><div class="tablewrap"><table class="t"><thead><tr><th>Start</th><th>Destination</th><th>Purpose</th><th class="r">Miles</th><th>Status</th></tr></thead><tbody>
      ${ls.map((l) => `<tr class="${l.why ? 'off' : ''}"><td>${esc(l.fromLabel)}</td><td>${esc(l.toLabel)}</td><td>${esc(l.purpose)}${l.ev?.sample ? ' <span class="tiny muted">sample</span>' : ''}</td>
      <td class="r"><input data-mi="${esc(legKey(l.from, l.to))}" type="number" step="0.1" min="0" value="${l.mi ?? ''}" placeholder="miles" style="width:96px;text-align:right"><div class="tiny muted">${l.how === 'estimate' ? 'estimate' : l.how === 'yours' ? 'saved' : 'unknown place'}</div></td>
      <td>${l.why ? `<span class="small muted">${esc(l.why)}</span>` : l.logged ? '<span class="pill ok">In the log</span>' : '<span class="pill gold">To add</span>'}</td></tr>`).join('')}</tbody></table></div></div>`).join('') : '<div class="empty">No driving on the AG’s calendar this month yet.</div>'}
    <div class="card"><h2>Events this month</h2><p class="desc">Untick anything the AG didn’t drive to (flights, events someone else drove to, cancellations).</p>${evs.filter((e) => e.date <= today()).map((e) => `<label class="check"><input type="checkbox" data-dr="${e.id}" ${drives(e) ? 'checked' : ''}><span><b>${esc(fmtDate(e.date))} ${esc(fmtTime(e.start))}</b> ${esc(e.subject)} <span class="small muted">${esc(e.location || 'no location')}</span></span></label>`).join('') || '<p class="muted">None.</p>'}</div>`;
  $('#sw-m', el).onchange = (e) => { UI.swMonth = e.target.value; SWP.mileage(el); };
  $$('[data-mi]', el).forEach((i) => i.onchange = () => { if (i.value === '') delete SW().overrides[i.dataset.mi]; else SW().overrides[i.dataset.mi] = +i.value; Store.save(); SWP.mileage(el); });
  $$('[data-dr]', el).forEach((c) => c.onchange = () => { SW().drive = SW().drive || {}; SW().drive[c.dataset.dr] = c.checked; Store.save(); SWP.mileage(el); });
  const row = (l) => ({ Date: `${+l.date.slice(5, 7)}/${+l.date.slice(8)}/${l.date.slice(0, 4)}`, Start: l.fromLabel, Destination: l.toLabel, Purpose: l.purpose, Miles: l.mi });
  const rows = toLog.map(row);
  $('#sw-copy', el).onclick = () => copyText(rows.map((r) => cols.map((c) => r[c] ?? '').join('\t')).join('\n'));
  $('#sw-csv', el).onclick = () => download(`mileage-${mon}.csv`, toCSV(counted.map(row), cols));
  $('#sw-add', el).onclick = async () => {
    const sheet = DB().settings.mileageSheetPattern.replace('{Month}', monthName).replace('{MM}', pad(m));
    const r = await Graph.excelAppend(DB().settings.mileageWorkbook, sheet, rows.map((x) => cols.map((c) => x[c] ?? '')));
    if (r.demo) {
      modal({ title: 'Outlook and Excel aren’t connected yet', body: `<p>Once connected, these ${rows.length} rows go straight onto the <b>${esc(sheet)}</b> sheet of <b>${esc(DB().settings.mileageWorkbook)}</b>. For now, copy them and paste into the first empty row.</p><div class="tablewrap"><table class="t"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${cols.map((c) => `<td>${esc(x[c] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, foot: `<button class="btn primary" data-cp>Copy rows and mark as added</button><button class="btn" data-x>Cancel</button>` }).el.querySelector('[data-cp]').onclick = async (e) => { await copyText(rows.map((x) => cols.map((c) => x[c] ?? '').join('\t')).join('\n')); SW().logged.push(...toLog.map((l) => l.key)); Store.save(); e.target.closest('.scrim').remove(); SWP.mileage(el); };
      return;
    }
    if (r.ok) { SW().logged.push(...toLog.map((l) => l.key)); Store.save(); toast(`Added ${plural(rows.length, 'row')} to ${sheet}`); SWP.mileage(el); } else toast('Excel refused: ' + r.error);
  };
};
function dueItems() {
  const out = [];
  for (const v of SW().vehicles) {
    if (v.regExpires && daysUntil(v.regExpires) <= 45) out.push([v, `Registration expires ${fmtDate(v.regExpires)}`, daysUntil(v.regExpires) < 0]);
    if (v.oilEvery && v.odometer - v.oilLast >= v.oilEvery - 500) out.push([v, `Oil change due at ${(+v.oilLast + +v.oilEvery).toLocaleString()} miles`, v.odometer - v.oilLast >= v.oilEvery]);
    if (v.washLast && daysUntil(v.washLast) <= -14) out.push([v, 'Due for a wash', false]);
    if (v.tiresLast && daysUntil(v.tiresLast) <= -180) out.push([v, 'Tire rotation and pressure check', false]);
  }
  return out;
}
SWP.vehicles = (el) => {
  const vs = SW().vehicles, due = dueItems();
  el.innerHTML = `${due.length ? `<div class="card"><h2>Due soon</h2>${due.map(([v, t, late]) => `<div class="item"><div class="body"><b>${esc(t)}</b><div class="meta">${esc(v.name)}</div></div><span class="pill ${late ? 'warn' : 'gold'}">${late ? 'overdue' : 'soon'}</span></div>`).join('')}</div>` : ''}
    <div class="row" style="margin-bottom:14px"><button class="btn primary" id="v-add">Add vehicle</button><button class="btn" id="v-svc" ${vs.length ? '' : 'disabled'}>Log service or a wash</button></div>
    ${vs.length ? vs.map((v) => `<div class="card"><div class="spread"><h2>${esc(v.name)}</h2><button class="btn sm" data-ved="${v.id}">Edit</button></div>
      <div class="grid4">${[['Vehicle', `${v.year} ${v.make} ${v.model}`], ['Plate', v.plate], ['Odometer', (+v.odometer || 0).toLocaleString()], ['Registration expires', fmtDate(v.regExpires)], ['Insurance', v.insurance], ['Fuel card', v.fuelCard], ['Last oil change', `${(+v.oilLast || 0).toLocaleString()} mi`], ['Last wash', fmtDate(v.washLast)]].map(([k, x]) => `<div><div class="tiny muted">${k}</div><b>${esc(x || '—')}</b></div>`).join('')}</div>
      ${v.notes ? `<p class="small">${esc(v.notes)}</p>` : ''}
      <h4>Service history</h4>${SW().service.filter((s) => s.vehicle === v.id).sort((a, b) => b.date.localeCompare(a.date)).map((s) => `<div class="small">${esc(fmtDate(s.date))}: ${esc(s.what)}${s.odometer ? ` · ${(+s.odometer).toLocaleString()} mi` : ''}${s.where ? ` · ${esc(s.where)}` : ''}</div>`).join('') || '<p class="small muted">None logged.</p>'}</div>`).join('') : '<div class="empty">No vehicles yet. Add the AG vehicle, or load sample data with Demo.</div>'}`;
  $('#v-add', el).onclick = () => editVehicle(null);
  $$('[data-ved]', el).forEach((b) => b.onclick = () => editVehicle(b.dataset.ved));
  $('#v-svc', el).onclick = () => {
    const md = modal({ title: 'Log service', body: `<div class="field"><label for="s-v">Vehicle</label><select id="s-v">${vs.map((v) => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></div><div class="field"><label for="s-w">What was done</label><select id="s-w"><option>Wash</option><option>Oil change</option><option>Tire rotation</option><option>Fuel</option><option>Repair</option><option>Inspection</option><option>Other</option></select></div><div class="grid2"><div class="field"><label for="s-d">Date</label><input id="s-d" type="date" value="${today()}"></div><div class="field"><label for="s-o">Odometer</label><input id="s-o" type="number"></div></div><div class="field"><label for="s-n">Notes or where</label><input id="s-n"></div>`, foot: '<button class="btn primary" data-save>Save</button>' });
    $('[data-save]', md.el).onclick = () => {
      const v = vs.find((x) => x.id === $('#s-v', md.el).value), what = $('#s-w', md.el).value, d = $('#s-d', md.el).value, o = +$('#s-o', md.el).value || 0;
      SW().service.push({ id: 'sv-' + uid(), vehicle: v.id, date: d, what, odometer: o, where: $('#s-n', md.el).value });
      if (o > (+v.odometer || 0)) v.odometer = o;
      if (what === 'Wash') v.washLast = d; if (what === 'Oil change') v.oilLast = o || v.odometer; if (what === 'Tire rotation') v.tiresLast = d;
      Store.save(); md.close(); render();
    };
  };
};
function editVehicle(id) {
  const v = id ? SW().vehicles.find((x) => x.id === id) : { id: 'v-' + uid(), name: 'AG vehicle', oilEvery: 5000 };
  const F = [['name', 'Name'], ['year', 'Year'], ['make', 'Make'], ['model', 'Model'], ['plate', 'Plate'], ['vin', 'VIN'], ['regExpires', 'Registration expires', 'date'], ['insurance', 'Insurance'], ['fuelCard', 'Fuel card (last 4 only)'], ['odometer', 'Odometer', 'number'], ['oilLast', 'Odometer at last oil change', 'number'], ['oilEvery', 'Oil change every (miles)', 'number'], ['washLast', 'Last wash', 'date'], ['tiresLast', 'Last tire rotation', 'date']];
  const md = modal({ title: id ? 'Edit vehicle' : 'Add vehicle', wide: true, body: `<div class="grid3">${F.map(([k, l, t]) => `<div class="field"><label for="ve-${k}">${l}</label><input id="ve-${k}" type="${t || 'text'}" value="${esc(v[k] ?? '')}"></div>`).join('')}</div><div class="field"><label for="ve-notes">Notes (where the go-bag lives, parking passes, quirks)</label><textarea id="ve-notes">${esc(v.notes || '')}</textarea></div>`, foot: `<button class="btn primary" data-save>Save</button>${id ? '<button class="btn danger" data-del>Remove</button>' : ''}` });
  $('[data-save]', md.el).onclick = () => { for (const [k, , t] of F) { const x = $('#ve-' + k, md.el).value; v[k] = t === 'number' ? +x : x; } v.notes = $('#ve-notes', md.el).value; if (!id) SW().vehicles.push(v); Store.save(); md.close(); render(); };
  if (id) $('[data-del]', md.el).onclick = async () => { if (await confirmBox(`Remove ${esc(v.name)} and its service history from Apis?`, 'Remove')) { SW().vehicles = SW().vehicles.filter((x) => x.id !== id); Store.save(); md.close(); render(); } };
}
SWP.places = (el) => {
  const P = allPlaces();
  el.innerHTML = `<p class="lede">Places Swarm recognizes in calendar locations, for mileage estimates. Add places the AG visits often; you can also just type miles on a trip and Swarm remembers that pair.</p>
    <div class="card"><h2>Add a place</h2><div class="grid4"><div class="field"><label for="pl-n">Name</label><input id="pl-n" placeholder="Utah County Security Center"></div><div class="field"><label for="pl-a">Words that appear in the calendar location</label><input id="pl-a" placeholder="security center, spanish fork"></div><div class="field"><label for="pl-ll">Latitude, longitude</label><input id="pl-ll" placeholder="40.1149, -111.6549"></div><div class="field"><label>&nbsp;</label><button class="btn primary" id="pl-add">Add</button></div></div><p class="tiny muted">Get the coordinates by right-clicking the spot in Google or Bing Maps.</p></div>
    <div class="tablewrap"><table class="t"><thead><tr><th>Place</th><th>Matches</th><th class="r">Miles from the House (estimate)</th><th></th></tr></thead><tbody>${Object.entries(P).map(([n, [la, lo, al]]) => `<tr><td><b>${esc(n)}</b></td><td class="small">${esc((al || []).join(', '))}</td><td class="r">${n === HOME ? '—' : (miles(HOME, n).mi ?? '').toString()}</td><td>${SW().places[n] ? `<button class="btn sm danger" data-pdel="${esc(n)}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('#pl-add', el).onclick = () => { const n = $('#pl-n', el).value.trim(), [la, lo] = $('#pl-ll', el).value.split(',').map(Number); if (!n || isNaN(la) || isNaN(lo)) return toast('Add a name and coordinates'); SW().places[n] = { lat: la, lng: lo, aliases: $('#pl-a', el).value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) }; Store.save(); render(); };
  $$('[data-pdel]', el).forEach((b) => b.onclick = () => { delete SW().places[b.dataset.pdel]; Store.save(); render(); });
};
DEMOS.swarm = {
  title: 'Swarm',
  load() { const s = sampleSwarm(); SW().vehicles = s.vehicles; SW().service = s.service; },
  steps: () => [
    ['Swarm reads the AG’s calendar', 'Apis + Outlook calendar', `<p>Each month, Swarm reads the <b>${esc(DB().settings.agCalendar)}</b> calendar and keeps events with a real-world location (Teams and phone calls are skipped).</p><div class="card tight"><b>Weber State University: law day panel</b> · Ogden<br><b>Layton police department visit</b> · Layton</div>`],
    ['It applies your rules', 'Apis', `<p>The day starts at the House, goes event to event, and comes back. House ↔ Capitol and House ↔ airport are never counted.</p><div class="tablewrap"><table class="t"><thead><tr><th>Start</th><th>Destination</th><th class="r">Miles</th></tr></thead><tbody><tr><td>House</td><td>Weber State University, Ogden</td><td class="r">45.1</td></tr><tr><td>Weber State University, Ogden</td><td>Layton</td><td class="r">10.2</td></tr><tr><td>Layton</td><td>House</td><td class="r">37.0</td></tr><tr class="off"><td>House</td><td>Utah State Capitol</td><td class="r">—</td></tr></tbody></table></div>`],
    ['You check the numbers', 'You', `<p>Miles are estimates until a maps service is connected. Type over any number and Swarm remembers it for that pair of places next time. Untick events the AG didn't drive to.</p>`],
    ['One click into the shared workbook', 'Apis + Excel', `<p>Swarm adds the new rows to the month's sheet in <b>${esc(DB().settings.mileageWorkbook)}</b> in SharePoint, and marks them so nothing is entered twice. Until Excel is connected, <b>Copy rows for Excel</b> gives you rows ready to paste.</p>`],
    ['The car, too', 'You', `<p>The Vehicles tab tracks registration, insurance, odometer, oil changes, washes and service history, and warns you before anything is due.</p>`],
  ],
};
