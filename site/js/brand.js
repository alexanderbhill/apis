/* Apis brand marks. The Apis bee is a top-down, faceted worker bee: kite wings, hexagon head, chevron abdomen,
   deliberately unlike Deseret Docket's round side-view bee and Beeline's bee with a dotted flight path. */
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
  teneral: (size = 40, cls = '') => `<svg class="mark ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="Teneral">
  <path d="M32 24 47.6 33 47.6 51 32 60 16.4 51 16.4 33Z" fill="#f6e7b8" stroke="#b8963e" stroke-width="2.2" stroke-linejoin="miter"/>
  <path d="M32 30 42.4 36 42.4 48 32 54 21.6 48 21.6 36Z" fill="#e3a52a" opacity=".35"/>
  <path d="M11 20 16 17 15 23Z M50 15 55 18 50 21Z" fill="#b8963e"/>
  <g fill="#c0deea" stroke="#3c5a78" stroke-width=".9" stroke-linejoin="round"><path d="M26 27 15 21 16 28 25 31Z"/><path d="M38 27 49 21 48 28 39 31Z"/></g>
  <path d="M32 24 37.4 27 37.4 33 32 36 26.6 33 26.6 27Z" fill="#e3a52a"/>
  <path d="M26.6 30.5 32 33.5 37.4 30.5 37.4 33 32 36 26.6 33Z" fill="#1c2430"/>
  <path d="M32 11 36.6 13.7 36.6 19.1 32 21.8 27.4 19.1 27.4 13.7Z" fill="#002147"/>
  <circle cx="30" cy="16" r="1.2" fill="#e9d8a6"/><circle cx="34" cy="16" r="1.2" fill="#e9d8a6"/>
  <g fill="none" stroke="#002147" stroke-width="1.8"><path d="M29.5 12 25 6 21 7"/><path d="M34.5 12 39 6 43 7"/></g>
  <path d="M32 21.8 32 24" stroke="#002147" stroke-width="2"/>
</svg>`,
};
// Line icons for the tabs (24px, currentColor).
const ICON = {
  retinue: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 7l2.5 1.5v3L12 13l-2.5-1.5v-3z"/><path d="M12 13v4"/><path d="M9 4.5 12 3l3 1.5"/><circle cx="4.5" cy="10" r="1.3"/><circle cx="19.5" cy="10" r="1.3"/><circle cx="6.5" cy="18" r="1.3"/><circle cx="17.5" cy="18" r="1.3"/></svg>`,
  teneral: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 10l6 3.5v6L12 23l-6-3.5v-6z"/><path d="M12 3.5l2 1.2v2.4L12 8.3 10 7.1V4.7z"/><path d="M10 6 7 4.5M14 6l3-1.5"/></svg>`,
  swarm: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 15l2-5.5A2 2 0 0 1 6.9 8h10.2a2 2 0 0 1 1.9 1.5L21 15v3h-2.5M5.5 18H3v-3h18"/><path d="M7 18h10"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/></svg>`,
  comb: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M7.5 3.5l3.5 2v4l-3.5 2-3.5-2v-4z"/><path d="M16.5 3.5l3.5 2v4l-3.5 2-3.5-2v-4z"/><path d="M12 12.5l3.5 2v4l-3.5 2-3.5-2v-4z"/></svg>`,
  pollen: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><path d="M12 10.2l2.6 1.5v3L12 16.2l-2.6-1.5v-3z"/></svg>`,
  nectar: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/></svg>`,
  apiary: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 8h16l-1.5-4h-13z"/><path d="M5 8h14v5H5zM4.5 13h15v6h-15z"/><path d="M10.5 19v-2.5h3V19"/></svg>`,
  play: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13l10-6.5z"/></svg>`,
};
