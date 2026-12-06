/* Apis brand marks. The Apis bee (masthead and favicon) is a top-down, faceted worker bee.
   Every page has a line icon in one family: 24px grid, 1.7 stroke, round joins, hexagons where they fit.
   Comb (three cells) set the style; the others follow it. */
'use strict';
const LOGO = {
  apis: (size = 40, cls = '') => `<svg class="mark ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="Apis">
  <defs><clipPath id="apisAbd"><path d="M32 33 39 37 39 49 32 60 25 49 25 37Z"/></clipPath></defs>
  <g fill="none" stroke="#e9d8a6" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square"><path d="M29 12 23 5 18 5"/><path d="M35 12 41 5 46 5"/></g>
  <g class="wing" fill="#c0deea" fill-opacity=".9" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round">
    <path d="M26 25 5 13 3 24 24 31Z"/><path d="M38 25 59 13 61 24 40 31Z"/>
    <path d="M26 30 10 34 14 43 27 35Z"/><path d="M38 30 54 34 50 43 37 35Z"/></g>
  <g stroke="#002147" stroke-opacity=".35" stroke-width=".8"><path d="M26 25 4 19"/><path d="M38 25 60 19"/></g>
  <path d="M32 10.5 36.6 13.2 36.6 18.6 32 21.3 27.4 18.6 27.4 13.2Z" fill="#e9d8a6"/>
  <path d="M32 21.5 38.2 24.6 38.2 30.4 32 33.5 25.8 30.4 25.8 24.6Z" fill="#e3a52a"/>
  <path d="M32 21.5 38.2 24.6 32 27.5 25.8 24.6Z" fill="#f2c45a"/>
  <path d="M32 33 39 37 39 49 32 60 25 49 25 37Z" fill="#e3a52a"/>
  <g clip-path="url(#apisAbd)" fill="#1c2430"><path d="M24 39.5 32 43.5 40 39.5 40 44 32 48 24 44Z"/><path d="M24 48 32 52 40 48 40 52.5 32 56.5 24 52.5Z"/></g>
  <path d="M32 33 39 37 32 40.5 25 37Z" fill="#f2c45a" opacity=".7"/>
  <path d="M32 60 32 63.5" stroke="#e9d8a6" stroke-width="1.6"/>
</svg>`,
};

/* Line icons (inner SVG only). ico(key, size) wraps them. */
const ICON_PATHS = {
  // Retinue: the queen's crown over a cell (the guide to attending the AG)
  retinue: '<path d="M5 11.5 4 5.5l4.2 3L12 3.5l3.8 5 4.2-3-1 6z"/><path d="M5 11.5h14"/><path d="M12 13.6l3.3 1.9v3.8L12 21.2l-3.3-1.9v-3.8z"/>',
  // Teneral: a young bee climbing out of its open cell
  teneral: '<path d="M6.3 13.6v5l5.7 3.2 5.7-3.2v-5"/><ellipse cx="12" cy="12.6" rx="2.5" ry="3.4"/><path d="M9.6 12.9h4.8"/><circle cx="12" cy="7.6" r="1.5"/><path d="M9.9 10.6C7.4 8.4 3.6 9.2 4.4 11.4c.6 1.5 3.3 1.4 5.5.3"/><path d="M14.1 10.6c2.5-2.2 6.3-1.4 5.5.8-.6 1.5-3.3 1.4-5.5.3"/><path d="M11.2 6.3 10.2 3.8M12.8 6.3l1-2.5"/>',
  // Swarm: the AG vehicle
  swarm: '<path d="M4.6 16.8H3.4v-3.4c0-.8.5-1.5 1.3-1.7L7 11l2.1-3.1c.4-.6 1-.9 1.7-.9h4.1c.7 0 1.3.3 1.7.9L18.7 11l1.6.5c.8.2 1.3.9 1.3 1.7v3.6h-1.2"/><path d="M9 16.8h6"/><path d="M7 11h11.7M12.6 7v4"/><circle cx="6.8" cy="16.9" r="2"/><circle cx="17.2" cy="16.9" r="2"/>',
  comb: '<path d="M7.5 3.5l3.5 2v4l-3.5 2-3.5-2v-4z"/><path d="M16.5 3.5l3.5 2v4l-3.5 2-3.5-2v-4z"/><path d="M12 12.5l3.5 2v4l-3.5 2-3.5-2v-4z"/>',
  // Pollen: a camera with a hexagon lens
  pollen: '<path d="M4.2 8.3h3L8.8 5.8h6.4l1.6 2.5h3a1.2 1.2 0 0 1 1.2 1.2v8.6a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 18.1V9.5a1.2 1.2 0 0 1 1.2-1.2z"/><path d="M12 10.1l3 1.75v3.5L12 17.1l-3-1.75v-3.5z"/><path d="M18 11h.01"/>',
  // Nectar: a thank-you note
  nectar: '<path d="M3.5 6.5h17v11.5h-17z"/><path d="M3.5 7l8.5 6.2L20.5 7"/><path d="M3.5 18l6.2-5.6M20.5 18l-6.2-5.6"/>',
  // Apiary: a Langstroth hive (telescoping cover, shallow super, deep body, bottom board, stand)
  apiary: '<path d="M2.8 3.6h18.4v2.6H2.8z"/><path d="M4.3 6.2h15.4v4.2H4.3zM4.3 10.4h15.4v6.4H4.3z"/><path d="M10.3 8.3h3.4M10.3 13.6h3.4"/><path d="M3.4 16.8h17.2v1.5H3.4z"/><path d="M9.5 16.8v-.9h5v.9"/><path d="M5.2 18.3v2.6M18.8 18.3v2.6"/>',
};
const ico = (key, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON_PATHS[key] || ''}</svg>`;
// The page mark: the icon in gold on a navy tile with a gold rule. Same for every page.
const markTile = (key, size = 56) => `<span class="mark navyback icotile" style="width:${size}px;height:${size}px">${ico(key, Math.round(size * 0.6))}</span>`;
const ICON = Object.assign(Object.fromEntries(Object.keys(ICON_PATHS).map((k) => [k, ico(k)])), {
  play: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>`,
  parking: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M9.5 17V7.5h3.6a2.9 2.9 0 0 1 0 5.8H9.5"/></svg>`,
  map: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/></svg>`,
});
