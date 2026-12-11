/* =============================================================================
 * HUDSON HERO — art.js  (illustrated style)
 * -----------------------------------------------------------------------------
 * Semi-realistic illustrated symbols, the middle ground between flat
 * placeholder art and bold cartoon stickers: soft shaded volumes, metallic
 * gold and silver frames on jewel-tone panels, thin ink lines, engraved gold
 * lettering and natural proportions. Everything is inline SVG / Canvas, so
 * the game stays a single file.
 *
 * Every piece is marked [ART PLACEHOLDER] and can be swapped for a rendered
 * asset by returning an <img> (or <video>/<canvas>) at the same square size:
 *
 *   ART.symbol('CAP')  ->  '<img src="assets/symbols/cap.webp" alt="">'
 *
 * Sully is drawn as a dignified illustration: calm, kind, competent.
 * Never a caricature or the butt of the joke.
 * ========================================================================== */
(function (root) {
  'use strict';
  var O = '#141a30';   // ink
  var INK = ' stroke="' + O + '" stroke-opacity=".8" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';

  function lg(id, stops, x2, y2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 || 0) + '" y2="' + (y2 == null ? 1 : y2) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>';
  }
  function rg(id, stops, cx, cy, r) {
    return '<radialGradient id="' + id + '" cx="' + (cx == null ? 0.5 : cx) + '" cy="' + (cy == null ? 0.36 : cy) + '" r="' + (r || 0.78) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</radialGradient>';
  }
  var DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    // Metals (frames, trim, lettering)
    lg('m-gold', [[0, '#fff4c2'], [0.22, '#f6d264'], [0.5, '#b97a16'], [0.74, '#f0c04c'], [1, '#7c4e0c']]) +
    lg('m-silver', [[0, '#ffffff'], [0.25, '#d5dde8'], [0.5, '#7f8ba0'], [0.76, '#cdd6e2'], [1, '#535e72']]) +
    lg('t-gold', [[0, '#fffbe2'], [0.45, '#ffd75c'], [0.56, '#e09d1e'], [1, '#a8650a']]) +
    lg('t-white', [[0, '#ffffff'], [1, '#c9dcf2']]) +
    // Materials (shaded volumes with a little bounce light at the bottom)
    lg('c-white', [[0, '#ffffff'], [0.55, '#e2e8f0'], [0.86, '#a3afc0'], [1, '#c6d0dc']]) +
    lg('c-grey', [[0, '#eef2f7'], [0.55, '#b1bccb'], [1, '#67748a']]) +
    lg('c-navy', [[0, '#4d67b1'], [0.6, '#1d2b60'], [1, '#2a3b78']]) +
    lg('c-gold', [[0, '#fff4c2'], [0.25, '#f6d264'], [0.55, '#bd7d18'], [0.8, '#eebd48'], [1, '#7c4e0c']]) +
    lg('c-red', [[0, '#ff8f7d'], [0.55, '#c8282f'], [1, '#76111a']]) +
    lg('c-yellow', [[0, '#fff27e'], [0.5, '#ffc21a'], [1, '#c87600']]) +
    lg('c-brown', [[0, '#a98f73'], [0.6, '#6f5743'], [1, '#43342a']]) +
    lg('c-wood', [[0, '#b0794a'], [1, '#6b4224']]) +
    lg('c-water', [[0, '#68c6ee'], [0.45, '#2577b6'], [1, '#0c3567']]) +
    lg('c-dusk', [[0, '#ffd29a'], [0.5, '#f08a5d'], [1, '#6a3f7a']]) +
    lg('c-skin', [[0, '#ffe2cb'], [0.6, '#efb48f'], [1, '#c98866']]) +
    lg('c-hair', [[0, '#ffffff'], [0.6, '#dfe3ea'], [1, '#a9b0bd']]) +
    lg('c-teal', [[0, '#9cf1ff'], [0.5, '#2a9fb5'], [1, '#0b4f63']]) +
    lg('c-green', [[0, '#9af5b6'], [0.55, '#1f9e55'], [1, '#0d5a2f']]) +
    lg('c-sky-glass', [[0, '#7cc6ff'], [1, '#2d6fc0']]) +
    lg('c-ground', [[0, '#b0703a'], [1, '#6a3c19']]) +
    lg('c-dark', [[0, '#3a4256'], [1, '#0e1220']]) +
    lg('c-silverw', [[0, '#ffffff'], [0.4, '#b9c5d6'], [1, '#3c4659']]) +
    lg('c-ruby', [[0, '#ff9ab8'], [0.45, '#c4234f'], [1, '#4a0618']]) +
    // Panels (jewel tones, lit from above)
    rg('p-sapphire', [[0, '#2f63b4'], [0.6, '#132d66'], [1, '#071431']]) +
    rg('p-crimson', [[0, '#b8442f'], [0.6, '#5c1820'], [1, '#26080e']]) +
    rg('p-violet', [[0, '#9255e0'], [0.6, '#3b1a78'], [1, '#150832']]) +
    rg('p-sky', [[0, '#cdebff'], [0.6, '#68acdd'], [1, '#2a5c92']]) +
    rg('p-navy', [[0, '#2c4f92'], [0.6, '#10224e'], [1, '#050d22']]) +
    rg('p-rose', [[0, '#e05a8e'], [0.6, '#781a49'], [1, '#30061b']]) +
    rg('p-teal', [[0, '#35b9bd'], [0.6, '#0f5a6f'], [1, '#042733']]) +
    rg('p-gold', [[0, '#ffe68f'], [0.6, '#c27f12'], [1, '#583203']]) +
    rg('p-red', [[0, '#dc4f3d'], [0.6, '#6e1515'], [1, '#2b0505']]) +
    rg('p-alert', [[0, '#ff7a3d'], [0.6, '#a3201a'], [1, '#3a0606']]) +
    rg('p-green', [[0, '#48cb7c'], [0.6, '#14603a'], [1, '#05291a']]) +
    rg('p-silver', [[0, '#f2f6fb'], [0.55, '#8693a9'], [1, '#262e3e']]) +
    rg('p-blue', [[0, '#4f9bff'], [0.6, '#123f8f'], [1, '#04153a']]) +
    rg('vignette', [[0.55, '#000', 0], [1, '#000', 0.5]], 0.5, 0.5, 0.72) +
    rg('glint', [[0, '#fff', 0.95], [1, '#fff', 0]], 0.5, 0.5, 0.5) +
    rg('shadow', [[0, '#000', 0.5], [1, '#000', 0]], 0.5, 0.5, 0.5) +
    rg('glow-gold', [[0, '#ffe9a0', 0.85], [1, '#ffb52e', 0]], 0.5, 0.5, 0.5) +
    rg('glow-green', [[0, '#b6ffcf', 0.9], [1, '#2bdc72', 0]], 0.5, 0.5, 0.5) +
    '<clipPath id="c-tile"><rect x="8" y="8" width="84" height="84" rx="10.5"/></clipPath>' +
    '<clipPath id="c-att"><circle cx="50" cy="48" r="27"/></clipPath>' +
    '</defs></svg>';

  function svg(body, cls) { return '<svg class="sym-svg illus ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + body + '</svg>'; }

  // Framed tile: jewel panel, vignette, bevelled metal frame.
  var TILES = {
    low: ['p-sapphire', 'm-silver'], high: ['p-crimson', 'm-gold'], wild: ['p-violet', 'm-gold'], sky: ['p-sky', 'm-silver'],
    navy: ['p-navy', 'm-silver'], rose: ['p-rose', 'm-gold'], teal: ['p-teal', 'm-silver'], gold: ['p-gold', 'm-gold'],
    red: ['p-red', 'm-gold'], green: ['p-green', 'm-silver'], alert: ['p-alert', 'm-silver'],
    blue: ['p-blue', 'm-silver'], silver: ['p-silver', 'm-silver']
  };
  // The three Hudson Rivers: each kind has its own colours, so you can tell
  // them apart the moment one lands.
  var HUD_LOOK = {
    DOUBLE:  { tile: 'blue',   sky: 'url(#c-dusk)', city: '#14254a', water: 'url(#c-water)',   label: 'x2',      size: 13,  pill: '#0b3d8a', pillEdge: 'm-silver', ink: '#ffffff' },
    UPGRADE: { tile: 'silver', sky: '#8a98b0',      city: '#3a4560', water: 'url(#c-silverw)', label: 'UPGRADE', size: 9.6, pill: '#2b3446', pillEdge: 'm-silver', ink: '#ffffff' },
    COLLECT: { tile: 'gold',   sky: '#ffe7a0',      city: '#6a3a08', water: 'url(#c-gold)',    label: 'COLLECT', size: 9.6, pill: '#4a2a04', pillEdge: 'm-gold',   ink: '#ffe58a' },
    '':      { tile: 'teal',   sky: 'url(#c-dusk)', city: '#1d2a4a', water: 'url(#c-water)',   label: 'HUDSON',  size: 9.6, pill: '#06091a', pillEdge: 'm-silver', ink: '#e9f7ff' }
  };
  function tile(kind) {
    var t = TILES[kind];
    return '<rect x="4" y="4" width="92" height="92" rx="14" fill="url(#' + t[0] + ')"/>' +
      '<rect x="4" y="4" width="92" height="92" rx="14" fill="url(#vignette)"/>' +
      '<rect x="5.6" y="5.6" width="88.8" height="88.8" rx="12.6" fill="none" stroke="url(#' + t[1] + ')" stroke-width="3.2"/>' +
      '<rect x="8" y="8" width="84" height="84" rx="10.5" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1"/>' +
      '<rect x="4" y="4" width="92" height="92" rx="14" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".8"/>' +
      '<path d="M16 7 H84" stroke="#fff" stroke-opacity=".55" stroke-width=".8" stroke-linecap="round"/>';
  }
  // Engraved lettering: soft drop shadow, metal fill, thin dark edge.
  function txt(s, y, size, fill, x, edge) {
    x = x || 50;
    var common = ' x="' + x + '" text-anchor="middle" font-size="' + size + '" font-weight="800" letter-spacing=".02em"';
    return '<text' + common + ' y="' + (y + size * 0.09) + '" fill="#000" fill-opacity=".6">' + s + '</text>' +
      '<text' + common + ' y="' + y + '" fill="' + (fill || 'url(#t-gold)') + '" stroke="' + (edge || '#3a2205') + '" stroke-width="' + Math.max(0.8, size / 12) + '" stroke-linejoin="round" paint-order="stroke">' + s + '</text>';
  }
  // Dark plaque behind a value, so it reads over any art.
  function plaque(y, w, h) {
    return '<rect x="' + (50 - w / 2) + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '" fill="#06091a" fill-opacity=".62" stroke="url(#m-gold)" stroke-width=".9"/>';
  }
  function glint(x, y, r) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r * 0.9 + '" fill="url(#glint)"/>' +
      '<path d="M' + (x - r) + ' ' + y + ' H' + (x + r) + ' M' + x + ' ' + (y - r) + ' V' + (y + r) + '" stroke="#fff" stroke-width=".7" stroke-linecap="round"/>';
  }
  function floorShadow(cx, cy, rx, ry) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#shadow)"/>'; }
  // Enlarges the art a little where a symbol has no caption.
  function fit(body, s, dy) { return '<g transform="translate(50 ' + (50 + (dy || 0)) + ') scale(' + (s || 1.12) + ') translate(-50 -50)">' + body + '</g>'; }

  /* Airliner, nose right, centred at 0,0, ~92 wide. A320-family proportions.
   * [ART PLACEHOLDER] Fictional livery; no airline branding. */
  function airliner(tail) {
    tail = tail || '#c8282f';
    var win = '';
    for (var x = -28; x <= 26; x += 4.2) win += '<rect x="' + x.toFixed(1) + '" y="-3.6" width="1.9" height="2.4" rx=".7"/>';
    return '<path d="M2 -3 L-12 -17 L-6 -17 L14 -4Z" fill="url(#c-grey)"' + INK + '/>' +                                     // far wing
      '<path d="M-38 -2 L-47 -9 L-42 -9 L-32 -3Z" fill="url(#c-grey)"' + INK + '/>' +                                          // far stabiliser
      '<path d="M-45 0 Q-47 -6 -38 -7 L28 -7 Q41 -7 46 -1 Q43 6 30 6.5 L-36 6.5 Q-44 6 -45 0Z" fill="url(#c-white)"' + INK + '/>' +
      '<path d="M-34 -6.5 L-45 -27 L-37.5 -27 L-23 -6.5Z" fill="' + tail + '"' + INK + '/>' +                              // fin
      '<path d="M-37 -24 L-31 -12" stroke="#fff" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M-42 2.2 L40 2.2" stroke="' + tail + '" stroke-width="1.3"/>' +                                                // cheatline
      '<g fill="#22304f">' + win + '</g>' +
      '<path d="M35 -5.6 Q40.5 -4.8 43.2 -2.2 L36.5 -2.2 Z" fill="#1b2440"/>' +                                               // flight deck glass
      '<path d="M-26 -5.6 Q0 -7.4 26 -5.6" stroke="#fff" stroke-width="1.1" fill="none" stroke-opacity=".9"/>' +             // top light
      '<path d="M-1 3 L-24 23 L-16 23 L15 5Z" fill="url(#c-grey)"' + INK + '/>' +                                             // near wing
      '<path d="M-16 23 L-24 23" stroke="#fff" stroke-opacity=".6" stroke-width=".8"/>' +
      '<path d="M-38 1 L-48 8 L-43 8 L-32 2Z" fill="url(#c-grey)"' + INK + '/>' +                                              // near stabiliser
      '<rect x="-9" y="8.5" width="16" height="7" rx="3.5" fill="url(#c-grey)"' + INK + '/>' +                                // engine
      '<ellipse cx="6.6" cy="12" rx="1.6" ry="3" fill="#1b2440"/>';
  }

  /* Canada goose in flight (the antagonist): long black neck, white
   * chinstrap, grey-brown body, a faintly determined brow. */
  function gooseShape(wingClass) {
    return '<g>' +
      '<path d="M-6 4 Q-26 22 -36 16 Q-22 12 -10 0Z" fill="#4b3b2f"' + INK + '/>' +                                          // far wing (down)
      '<path d="M-28 6 L-40 2 L-39 10 L-28 11Z" fill="#20191a"' + INK + '/><path d="M-30 10 L-38 12 L-29 13Z" fill="#f3efe6"/>' + // tail
      '<path d="M-30 8 Q-28 -2 -6 -2 Q14 -2 20 4 Q16 14 -2 15 Q-24 16 -30 8Z" fill="url(#c-brown)"' + INK + '/>' +             // body
      '<path d="M4 2 Q18 1 20 5 Q16 13 2 14 Q8 8 4 2Z" fill="#e4d8c3" fill-opacity=".9"/>' +                                   // breast
      '<path d="M-22 6 q3 -2 6 0 M-15 9 q3 -2 6 0 M-8 6 q3 -2 6 0 M-18 12 q3 -2 6 0" stroke="#fff" stroke-opacity=".28" stroke-width=".9" fill="none"/>' +
      '<g' + (wingClass ? ' class="' + wingClass + '"' : '') + '><path d="M-14 1 Q-28 -26 -8 -36 Q-2 -22 8 -1Z" fill="url(#c-brown)"' + INK + '/>' + // near wing (up)
      '<path d="M-8 -36 Q-14 -30 -18 -22 M-6 -30 Q-12 -22 -14 -12 M-2 -22 Q-6 -14 -6 -4" stroke="#2b2119" stroke-opacity=".55" stroke-width="1" fill="none"/>' +
      '<path d="M-11 -34 Q-24 -26 -24 -12" stroke="#2b2119" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-opacity=".7"/></g>' +
      '<path d="M15 3 Q24 -4 27 -15" stroke="' + O + '" stroke-opacity=".8" stroke-width="7.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M15 3 Q24 -4 27 -15" stroke="#1d1a1c" stroke-width="5.4" fill="none" stroke-linecap="round"/>' +            // neck
      '<ellipse cx="30" cy="-18" rx="6.6" ry="4.6" fill="#1d1a1c"' + INK + '/>' +                                             // head
      '<path d="M26 -15.5 Q29 -12 33 -14.5 Q30 -15 28 -18Z" fill="#f6f2ea"/>' +                                               // chinstrap
      '<path d="M36 -19.6 L43 -17.6 L36 -15.6Z" fill="#141214"' + INK + '/>' +                                                // bill
      '<circle cx="32.2" cy="-19.4" r="1.15" fill="#e9d9a8"/><circle cx="32.4" cy="-19.6" r=".55" fill="#000"/>' +
      '<path d="M30.2 -21.6 L34.2 -20.6" stroke="#5a5a62" stroke-width=".9" stroke-linecap="round"/>' +                        // brow
      '<path d="M28 -21.4 Q31 -23 34 -21.6" stroke="#fff" stroke-opacity=".35" stroke-width=".7" fill="none"/>' +
      '</g>';
  }

  /* Flock colours: [glow, rim, deep]. */
  var BAND = { BLUE: ['#2f8cff', '#8fd0ff', '#0b3d8a'], SILVER: ['#b9c6da', '#ffffff', '#4d5a70'], GOLD: ['#ffb21e', '#ffe58a', '#8a5200'] };
  // Faceted gem, centred at x,y, radius r.
  function gem(x, y, r, col) {
    var p = function (pts) { return pts.map(function (q) { return (x + q[0] * r).toFixed(1) + ' ' + (y + q[1] * r).toFixed(1); }).join(' L'); };
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r * 1.5 + '" fill="' + col[0] + '" fill-opacity=".45"/>' +
      '<path d="M' + p([[-1, -0.35], [-0.5, -0.9], [0.5, -0.9], [1, -0.35], [0, 1]]) + 'Z" fill="' + col[0] + '" stroke="' + col[2] + '" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M' + p([[-1, -0.35], [1, -0.35]]) + ' M' + p([[-0.5, -0.9], [-0.3, -0.35], [0, 1]]) + ' M' + p([[0.5, -0.9], [0.3, -0.35], [0, 1]]) + '" stroke="' + col[2] + '" stroke-opacity=".7" stroke-width=".8" fill="none"/>' +
      '<path d="M' + p([[-0.5, -0.9], [0.5, -0.9], [0.3, -0.35], [-0.3, -0.35]]) + 'Z" fill="' + col[1] + '" fill-opacity=".85"/>' +
      '<path d="M' + p([[-0.75, -0.3], [-0.1, 0.7]]) + '" stroke="#fff" stroke-opacity=".8" stroke-width="1" stroke-linecap="round"/>';
  }
  // Small flock bird for the flock panels: a goose silhouette in flight,
  // nose right, tinted in the flock's colour.
  function flockBird(color, size) {
    var col = BAND[color] || BAND.BLUE;
    return '<svg class="fb" viewBox="-22 -16 44 30" width="' + size + '" height="' + Math.round(size * 0.68) + '" aria-hidden="true">' +
      '<path d="M-17 3 Q-6 -2 6 0 Q10 -1 13 -5 Q15 -8 18 -7 L21 -6 L17 -4.6 Q15 -2 11 2 Q4 6 -6 5.6 Q-13 5.6 -17 3Z" fill="' + col[0] + '" stroke="' + col[2] + '" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<g class="w"><path d="M-6 1 L1 -14 L6 -13 L3 1Z" fill="' + col[1] + '" stroke="' + col[2] + '" stroke-width="1.1" stroke-linejoin="round"/></g>' +
      '<path d="M13 -6.4 L16 -5.6" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>';
  }

  /* Captain bust (COLLECT symbol, loading screen).
   * [ART PLACEHOLDER] Respectful likeness: short white hair, white
   * moustache, calm eyes, 2009 captain's uniform with four stripes. */
  function bust() { return '<g>' + bustBody() + head() + '</g>'; }
  function bustBody() {
    return '' +
      '<path d="M-38 62 Q-38 32 -13 27 L13 27 Q38 32 38 62Z" fill="url(#c-navy)"' + INK + '/>' +
      '<path d="M-34 36 L-20 33 M-35 40 L-21 37 M-36 44 L-22 41 M34 36 L20 33 M35 40 L21 37 M36 44 L22 41" stroke="url(#m-gold)" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M-10 27 L0 47 L10 27Z" fill="url(#c-white)"' + INK + '/>' +
      '<path d="M-2.6 31 L0 52 L2.6 31 L0 29Z" fill="#1b2347"/>' +
      '<path d="M-10 27 L-15 50 L0 47Z M10 27 L15 50 L0 47Z" fill="#26377a"' + INK + '/>' +
      '<path d="M7 40 C11 38 15 38 19 39 C15 41 11 42 8 43Z" fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".6"/>';
  }
  function head() {
    return '' +
      '<path d="M-6 12 L6 12 L7 28 L-7 28Z" fill="url(#c-skin)"' + INK + '/>' +
      '<path d="M-6 22 Q0 26 6 22" stroke="#b97a5a" stroke-opacity=".5" stroke-width="1.2" fill="none"/>' +
      '<ellipse cx="-16.6" cy="1" rx="3.2" ry="5.4" fill="url(#c-skin)"' + INK + '/><ellipse cx="16.6" cy="1" rx="3.2" ry="5.4" fill="url(#c-skin)"' + INK + '/>' +
      '<path d="M-16 -4 Q-17 11 -9 18 Q0 24 9 18 Q17 11 16 -4 Q15 -20 0 -21 Q-15 -20 -16 -4Z" fill="url(#c-skin)"' + INK + '/>' +
      '<path d="M-15 2 Q-13 12 -7 17 M15 2 Q13 12 7 17" stroke="#c48262" stroke-opacity=".45" stroke-width="2.2" fill="none" stroke-linecap="round"/>' + // jaw shading
      '<path d="M-16.4 -3 Q-18 -16 -8 -21 Q2 -25 12 -20 Q18 -15 16.4 -3 Q15 -11 10 -14 Q2 -12 -4 -15 Q-12 -12 -16.4 -3Z" fill="url(#c-hair)"' + INK + '/>' +
      '<path d="M-10 -18 Q-4 -20 2 -18 M-6 -21 Q2 -22 8 -19" stroke="#9aa2b0" stroke-width=".7" fill="none"/>' +
      '<path d="M-11 -6.4 Q-7 -8.6 -3 -6.8 M3 -6.8 Q7 -8.6 11 -6.4" stroke="#e8ebf0" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M-11 -6.4 Q-7 -8.6 -3 -6.8 M3 -6.8 Q7 -8.6 11 -6.4" stroke="#8d95a3" stroke-width=".6" fill="none"/>' +
      '<path d="M-10 -2 Q-6.6 -4.4 -3.2 -2 Q-6.6 -0.6 -10 -2Z M3.2 -2 Q6.6 -4.4 10 -2 Q6.6 -0.6 3.2 -2Z" fill="#fff"/>' +
      '<circle cx="-6.4" cy="-2.1" r="1.35" fill="#4f6b84"/><circle cx="6.6" cy="-2.1" r="1.35" fill="#4f6b84"/>' +
      '<circle cx="-6.4" cy="-2.1" r=".6" fill="#111"/><circle cx="6.6" cy="-2.1" r=".6" fill="#111"/>' +
      '<path d="M-10.4 -2.2 Q-6.6 -4.8 -3 -2.2 M3 -2.2 Q6.6 -4.8 10.4 -2.2" stroke="#3a2a24" stroke-width=".8" fill="none"/>' +
      '<path d="M0 -1 Q-1.2 5 -2.4 7 Q0 8.4 2.4 7" stroke="#b9775a" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
      '<path d="M-10.5 12 Q-5 8 0 9.6 Q5 8 10.5 12 Q6 14.6 0 13 Q-6 14.6 -10.5 12Z" fill="url(#c-hair)" stroke="#8d95a3" stroke-width=".7"/>' + // moustache
      '<path d="M-6 11 l1 1.6 M-3 10.4 l.6 1.8 M3 10.4 l-.6 1.8 M6 11 l-1 1.6" stroke="#9aa2b0" stroke-width=".5"/>' +
      '<path d="M-4 15.6 Q0 17 4 15.6" stroke="#9c5a45" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
      '<path d="M-12 8 Q-11 12 -9 14 M12 8 Q11 12 9 14" stroke="#c48262" stroke-opacity=".5" stroke-width=".8" fill="none"/>';
  }

  function skyline(color, base) {
    var xs = [8, 16, 23, 32, 40, 47, 56, 63, 71, 79, 86], hs = [12, 20, 14, 28, 18, 34, 22, 15, 26, 13, 18], s = '<g fill="' + color + '">';
    xs.forEach(function (x, i) { s += '<rect x="' + x + '" y="' + (base - hs[i]) + '" width="' + (i % 3 === 1 ? 7 : 8) + '" height="' + hs[i] + '"/>'; });
    s += '</g><g fill="#ffe7a0" fill-opacity=".55">';
    xs.forEach(function (x, i) { if (i % 2) for (var wy = base - hs[i] + 3; wy < base - 2; wy += 4) s += '<rect x="' + (x + 2) + '" y="' + wy + '" width="1.4" height="1.4"/><rect x="' + (x + 4.4) + '" y="' + wy + '" width="1.4" height="1.4"/>'; });
    return s + '</g>';
  }
  function water(y, fill) {
    return '<g clip-path="url(#c-tile)"><rect x="5" y="' + y + '" width="90" height="' + (95 - y) + '" fill="' + fill + '"/>' +
      '<path d="M10 ' + (y + 5) + ' h12 M30 ' + (y + 9) + ' h16 M58 ' + (y + 6) + ' h10 M74 ' + (y + 12) + ' h12 M18 ' + (y + 15) + ' h14 M48 ' + (y + 18) + ' h18" stroke="#fff" stroke-opacity=".35" stroke-width="1" stroke-linecap="round"/></g>';
  }

  var SYMBOL_ART = {
    // [ART PLACEHOLDER] Quick Reference Handbook on a clipboard, items ticked.
    QRH: function () {
      var row = function (y) {
        return '<path d="M31 ' + y + ' l3.6 3.6 l7 -8" stroke="#1d8a4a" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M46 ' + (y + 0.6) + ' H70 M46 ' + (y + 4.6) + ' H64" stroke="#7d8798" stroke-width="1.4" stroke-linecap="round"/>';
      };
      return svg(tile('low') + fit(
        floorShadow(52, 86, 30, 5) +
        '<rect x="22" y="16" width="56" height="70" rx="5" fill="url(#c-wood)"' + INK + '/>' +
        '<rect x="27" y="22" width="46" height="60" rx="1.5" fill="url(#c-white)"' + INK + '/>' +
        '<text x="50" y="33" text-anchor="middle" font-size="7" font-weight="800" fill="#b3261e" letter-spacing=".08em">QRH</text>' +
        '<path d="M33 36 H67" stroke="#b3261e" stroke-width=".8"/>' +
        row(44) + row(56) + row(68) +
        '<path d="M38 12 H62 Q64 12 64 14 V22 H36 V14 Q36 12 38 12Z" fill="url(#m-silver)"' + INK + '/>' +
        '<circle cx="50" cy="16" r="2.2" fill="#3a4256"/>', 1.04, 0));
    },
    // [ART PLACEHOLDER] Gold pilot wings with an enamel shield.
    WNG: function () {
      var wing = '<path d="M44 48 C34 36 18 31 6 35 C10 39 13 41 17 43 C12 45 9 48 10 52 C16 54 21 55 25 55 C21 57 19 59 20 62 C30 62 38 58 44 54Z" fill="url(#c-gold)"' + INK + '/>' +
        '<path d="M14 39 L34 43 M13 45 L34 47 M14 51 L36 51 M22 57 L38 55" stroke="#8a5a10" stroke-width="1" stroke-linecap="round"/>' +
        '<path d="M10 36 C20 33 32 36 42 46" stroke="#fff6cf" stroke-width=".9" fill="none" stroke-opacity=".8"/>';
      return svg(tile('low') + fit(
        floorShadow(50, 72, 34, 5) +
        wing + '<g transform="translate(100 0) scale(-1 1)">' + wing + '</g>' +
        '<path d="M50 36 L61 40 Q61 56 50 62 Q39 56 39 40Z" fill="url(#m-silver)"' + INK + '/>' +
        '<path d="M50 39.5 L58 42.4 Q58 54 50 58.6 Q42 54 42 42.4Z" fill="#23408f"/>' +
        '<path d="M50 43 l1.6 3.4 3.7 .4 -2.8 2.5 .8 3.6 -3.3 -1.9 -3.3 1.9 .8 -3.6 -2.8 -2.5 3.7 -.4Z" fill="url(#t-gold)"/>' +
        glint(30, 38, 4), 0.94, 0));
    },
    // [ART PLACEHOLDER] Attitude indicator: sky over ground, aircraft symbol.
    ATT: function () {
      return svg(tile('low') + fit(
        '<circle cx="50" cy="48" r="33" fill="url(#c-dark)"' + INK + '/>' +
        '<circle cx="50" cy="48" r="31" fill="none" stroke="url(#m-silver)" stroke-width="2.4"/>' +
        '<g clip-path="url(#c-att)"><g transform="rotate(-14 50 48)"><rect x="10" y="0" width="80" height="48" fill="url(#c-sky-glass)"/><rect x="10" y="48" width="80" height="52" fill="url(#c-ground)"/>' +
        '<line x1="10" y1="48" x2="90" y2="48" stroke="#fff" stroke-width="1.6"/>' +
        '<path d="M43 40 H57 M45.5 32 H54.5 M43 56 H57 M45.5 64 H54.5" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></g></g>' +
        '<path d="M28 48.5 h13 l9 6 l9 -6 h13" fill="none" stroke="#141a30" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<path d="M28 48.5 h13 l9 6 l9 -6 h13" fill="none" stroke="#ffcd2e" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<circle cx="50" cy="48" r="1.8" fill="#ffcd2e" stroke="#141a30" stroke-width=".8"/>' +
        '<path d="M28 32 Q38 21 54 20" stroke="#fff" stroke-opacity=".45" stroke-width="2.2" fill="none" stroke-linecap="round"/>', 1.1, 0));
    },
    // [ART PLACEHOLDER] Barometric altimeter, black face, reading ~2,800 ft.
    ALT: function () {
      var t = '', n = '';
      for (var i = 0; i < 50; i++) {
        var a = i * 7.2 * Math.PI / 180, r1 = i % 5 ? 25.5 : 23;
        t += '<line x1="' + (50 + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (48 - r1 * Math.cos(a)).toFixed(1) + '" x2="' + (50 + 27.5 * Math.sin(a)).toFixed(1) + '" y2="' + (48 - 27.5 * Math.cos(a)).toFixed(1) + '" stroke="#e9edf3" stroke-width="' + (i % 5 ? 0.6 : 1.3) + '"/>';
      }
      for (i = 0; i < 10; i++) { var b = i * 36 * Math.PI / 180; n += '<text x="' + (50 + 18.6 * Math.sin(b)).toFixed(1) + '" y="' + (48 - 18.6 * Math.cos(b) + 2.6).toFixed(1) + '" text-anchor="middle" font-size="7" font-weight="700" fill="#e9edf3">' + i + '</text>'; }
      var hand = function (deg, len, w, col) { var a = deg * Math.PI / 180; return '<line x1="50" y1="48" x2="' + (50 + len * Math.sin(a)).toFixed(1) + '" y2="' + (48 - len * Math.cos(a)).toFixed(1) + '" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>'; };
      return svg(tile('low') + fit(
        '<circle cx="50" cy="48" r="34" fill="url(#m-silver)"' + INK + '/>' +
        '<circle cx="50" cy="48" r="30.5" fill="url(#c-dark)" stroke="#000" stroke-width="1"/>' + t + n +
        '<rect x="44" y="53" width="12" height="6" rx="1" fill="#0b0e18" stroke="#5f6a80" stroke-width=".5"/><text x="50" y="57.6" text-anchor="middle" font-size="4.4" font-weight="700" fill="#e9edf3">2800</text>' +
        hand(288, 23, 1.8, '#f3f5f8') + hand(101, 14, 3, '#f3f5f8') +
        '<circle cx="50" cy="48" r="2.6" fill="url(#m-silver)" stroke="#000" stroke-width=".6"/>' +
        '<path d="M26 34 Q36 20 54 18" stroke="#fff" stroke-opacity=".4" stroke-width="2.4" fill="none" stroke-linecap="round"/>', 1.08, 0));
    },
    // [ART PLACEHOLDER] Commuter ferry on the river (unbranded).
    FER: function () {
      return svg(tile('high') +
        '<g clip-path="url(#c-tile)"><rect x="5" y="5" width="90" height="56" fill="url(#c-dusk)" fill-opacity=".55"/></g>' +
        skyline('#3a2236', 60) + water(60, 'url(#c-water)') +
        floorShadow(50, 72, 38, 4) +
        '<path d="M12 56 L88 56 L80 71 L20 71Z" fill="url(#c-white)"' + INK + '/>' +
        '<path d="M16 63 L84 63" stroke="#c8282f" stroke-width="2.2"/><path d="M18 66.5 L82 66.5" stroke="#23408f" stroke-width="1.2"/>' +
        '<rect x="22" y="40" width="54" height="16" rx="2.5" fill="url(#c-white)"' + INK + '/>' +
        '<rect x="34" y="29" width="30" height="11" rx="2" fill="url(#c-white)"' + INK + '/>' +
        '<g fill="#1b2a4a">' + [26, 33, 40, 47, 54, 61, 68].map(function (x) { return '<rect x="' + x + '" y="45" width="5" height="5" rx="1"/>'; }).join('') + '<rect x="37" y="32" width="24" height="4" rx="1"/></g>' +
        '<path d="M24 44 H74" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/>' +
        '<rect x="62" y="22" width="5" height="7" fill="url(#c-red)"' + INK + '/>' +
        '<path d="M14 73 q8 -3 16 0 t16 0 t16 0 t16 0" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" fill="none"/>');
    },
    // [ART PLACEHOLDER] Inflated life vest with whistle, light and straps.
    VST: function () {
      return svg(tile('high') + fit(
        floorShadow(50, 86, 30, 4.5) +
        '<path d="M28 16 Q38 20 44 28 L44 78 Q36 86 26 80 Q17 73 19 55 Q21 32 28 16Z" fill="url(#c-yellow)"' + INK + '/>' +
        '<path d="M72 16 Q62 20 56 28 L56 78 Q64 86 74 80 Q83 73 81 55 Q79 32 72 16Z" fill="url(#c-yellow)"' + INK + '/>' +
        '<path d="M28 16 Q50 26 72 16" fill="none"' + INK + '/>' +
        '<path d="M31 30 Q27 50 30 74 M69 30 Q73 50 70 74" stroke="#b86c00" stroke-opacity=".5" stroke-width="1" fill="none"/>' +
        '<path d="M26 26 Q24 40 25 52" stroke="#fff" stroke-opacity=".65" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<rect x="20" y="58" width="60" height="5" rx="1.5" fill="url(#c-dark)"' + INK + '/>' +
        '<rect x="45" y="56.5" width="10" height="8" rx="1.5" fill="url(#m-silver)"' + INK + '/>' +
        '<rect x="62" y="34" width="6" height="8" rx="1.5" fill="url(#c-red)"' + INK + '/><circle cx="65" cy="33" r="2" fill="#fff" fill-opacity=".8"/>' +
        '<path d="M36 40 L40 46" stroke="#555" stroke-width="1"/><rect x="34" y="45" width="7" height="3.4" rx="1.4" fill="url(#c-red)"' + INK + '/>', 1.04, 0));
    },
    // [ART PLACEHOLDER] LaGuardia-style control tower at dusk (generic).
    TWR: function () {
      return svg(tile('high') +
        '<g clip-path="url(#c-tile)"><rect x="5" y="5" width="90" height="90" fill="url(#c-dusk)" fill-opacity=".45"/></g>' +
        floorShadow(50, 88, 26, 3) +
        '<path d="M43 46 L57 46 L60 88 L40 88Z" fill="url(#c-white)"' + INK + '/>' +
        '<path d="M50 46 L50 88" stroke="#8a96a8" stroke-width=".7"/>' +
        '<path d="M30 28 L70 28 L64 46 L36 46Z" fill="url(#c-teal)"' + INK + '/>' +
        '<path d="M38 30 L44 44 M50 30 L50 44 M62 30 L56 44" stroke="#063646" stroke-opacity=".6" stroke-width="1"/>' +
        '<path d="M33 31 L46 31" stroke="#fff" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round"/>' +
        '<rect x="32" y="22" width="36" height="6" rx="1.5" fill="url(#c-grey)"' + INK + '/>' +
        '<rect x="34" y="46" width="32" height="4" rx="1" fill="url(#c-grey)"' + INK + '/>' +
        '<path d="M50 9 L50 22 M46 13 L54 13" stroke="#3a4256" stroke-width="1.4"/>' +
        '<circle cx="50" cy="8" r="5" fill="url(#glow-gold)"/><circle cx="50" cy="8.6" r="1.8" fill="#ff5240"/>' +
        '<rect x="14" y="88" width="72" height="3" fill="#3a2a36"/>');
    },
    // [ART PLACEHOLDER] Captain's cap: white cover, gold braid, gloss visor.
    CAP: function () {
      return svg(tile('high') + fit(
        floorShadow(50, 80, 34, 5) +
        '<path d="M13 40 Q50 10 87 40 Q85 50 77 56 L23 56 Q15 50 13 40Z" fill="url(#c-white)"' + INK + '/>' +
        '<path d="M22 32 Q50 18 78 32" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<path d="M22 54 L78 54 L76 66 L24 66Z" fill="url(#c-navy)"' + INK + '/>' +
        '<path d="M24 60 L76 60" stroke="url(#m-gold)" stroke-width="2.4"/>' +
        '<path d="M20 66 Q50 81 80 66 Q72 76 50 78 Q28 76 20 66Z" fill="#0b0f20"' + INK + '/>' +
        '<path d="M28 69.5 Q50 76 70 69.5" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M26 66 Q38 70 50 70 M74 66 Q62 70 50 70" stroke="url(#m-gold)" stroke-width="1.4" fill="none"/>' +
        '<path d="M50 39 C42 34 33 34 27 36 C33 39 40 42 48 44Z M50 39 C58 34 67 34 73 36 C67 39 60 42 52 44Z" fill="url(#c-gold)" stroke="#5a3a08" stroke-width=".7"/>' +
        '<path d="M50 34 L56 37 Q56 45 50 48 Q44 45 44 37Z" fill="url(#c-gold)" stroke="#5a3a08" stroke-width=".7"/>' +
        glint(58, 22, 4), 1.06, 0));
    },
    // [ART PLACEHOLDER] A320 side-stick with the takeover pushbutton.
    // ("My aircraft." 15:27:23 — the Captain takes control.)
    WILD: function () {
      return svg(tile('wild') +
        '<circle cx="50" cy="40" r="32" fill="url(#glow-gold)" opacity=".45"/>' +
        '<path d="M26 60 L74 60 L70 66 L30 66Z" fill="url(#c-dark)"' + INK + '/>' +
        '<path d="M34 60 Q50 54 66 60" fill="#1a1f30"' + INK + '/>' +
        '<path d="M44 58 Q42 44 40 30 Q39 16 50 12 Q61 14 60 26 Q59 36 56 44 Q55 52 56 58Z" fill="url(#c-dark)"' + INK + '/>' +
        '<path d="M43 30 Q42 20 48 15" stroke="#fff" stroke-opacity=".35" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="56" cy="19" rx="3.6" ry="2.6" fill="url(#c-red)"' + INK + '/>' +
        '<path d="M58 34 L62 33 L62 40 L57 41Z" fill="#2a3042"' + INK + '/>' +
        plaque(64, 54, 9) +
        '<text x="50" y="70.6" text-anchor="middle" font-size="5.6" font-weight="800" letter-spacing=".12em" fill="#ffe39a">MY AIRCRAFT</text>' +
        txt('WILD', 90, 20) +
        glint(20, 20, 5) + glint(82, 30, 4));
    },
    // [ART PLACEHOLDER] Canada goose in flight. SCATTER.
    // Banded geese (cell.color: BLUE / SILVER / GOLD) glow in their flock's
    // colour and wear a faceted gem: they fly up to that flock.
    GOOSE: function (cell) {
      var col = cell && cell.color && BAND[cell.color];
      return svg(tile('sky') +
        (col ? '<circle cx="52" cy="52" r="40" fill="' + col[0] + '" fill-opacity=".5"/><circle cx="52" cy="52" r="30" fill="' + col[1] + '" fill-opacity=".35"/>' +
          '<rect x="6" y="6" width="88" height="88" rx="13" fill="none" stroke="' + col[1] + '" stroke-width="3.4"/>' : '') +
        '<path d="M12 26 q4 -5 10 -3 q4 -5 10 0 q5 1 3 5 h-22z M64 74 q3 -4 8 -2 q3 -4 8 0 q4 1 2 4 h-17z" fill="#fff" fill-opacity=".7"/>' +
        '<g transform="translate(53 56) scale(.86)">' + gooseShape() + '</g>' +
        (col ? gem(20, 21, 10, col) : '') +
        txt('SCATTER', 91, 10, 'url(#t-white)', 50, '#123056'), 'sym-goose');
    },
    // [ART PLACEHOLDER] Descending airliner + value. Main "money" symbol.
    PLANE: function (cell, fmt) {
      var isJp = cell && cell.jp;
      var bare = cell && cell.bare;
      var t = isJp ? root.HH_CONFIG.jackpots[cell.jp].name : (!bare && cell && cell.value != null ? fmt(cell.value) : '');
      var size = isJp ? (t.length > 10 ? 8.4 : 11) : (t.length > 7 ? 14 : 17);
      return svg(tile(isJp ? 'rose' : 'navy') +
        '<path d="M8 24 L28 31 M10 34 L24 38 M16 14 L32 22" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-opacity=".4"/>' +
        '<g transform="translate(53 40) rotate(14) scale(.74)">' + airliner(isJp ? '#e0a020' : '#c8282f') + '</g>' +
        plaque(70, bare ? 80 : Math.min(84, t.length * size * 0.6 + 14), 20) +
        (t ? txt(t, 85, size, isJp ? 'url(#t-white)' : 'url(#t-gold)', 50, isJp ? '#4a0d2a' : '#3a2205') : ''), 'sym-plane');
    },
    // [ART PLACEHOLDER] Gold medal on a ribbon, "155". FREE SPINS.
    MEDAL: function () {
      return svg(tile('rose') +
        '<path d="M32 6 L46 34 L38 37 L26 10Z" fill="#23408f"' + INK + '/><path d="M36 7 L43 22" stroke="#fff" stroke-width="2.2" stroke-opacity=".8"/>' +
        '<path d="M68 6 L54 34 L62 37 L74 10Z" fill="#b3261e"' + INK + '/><path d="M64 7 L57 22" stroke="#fff" stroke-width="2.2" stroke-opacity=".8"/>' +
        '<circle cx="50" cy="50" r="24" fill="url(#c-gold)"' + INK + '/>' +
        '<circle cx="50" cy="50" r="18.6" fill="none" stroke="#8a5a10" stroke-width="1.2"/>' +
        '<path d="M35 56 Q33 46 38 38 M65 56 Q67 46 62 38" stroke="#8a5a10" stroke-width="1" fill="none" stroke-dasharray="2 1.6"/>' +
        txt('155', 56, 15, 'url(#t-gold)') +
        '<path d="M37 40 Q42 33 50 32" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-opacity=".75"/>' +
        glint(76, 26, 4.5) +
        plaque(78, 64, 13) + txt('FREE SPINS', 88, 9), 'sym-medal');
    },
    // [ART PLACEHOLDER] Captain bust. COLLECT, reel 5 only.
    SULLY: function () {
      return svg(tile('red') +
        '<circle cx="50" cy="40" r="32" fill="url(#glow-gold)" opacity=".35"/>' +
        '<g clip-path="url(#c-tile)"><g transform="translate(50 42) scale(.86)">' + bust() + '</g></g>' +
        plaque(74, 66, 15) + txt('COLLECT', 85.5, 11), 'sym-sully');
    },
    // [ART PLACEHOLDER] The Hudson: skyline, river, rescue boat. Blue x2,
    // Silver UPGRADE, Gold COLLECT (cell.effect).
    HUDSON: function (cell, fmt) {
      var L = HUD_LOOK[(cell && cell.effect) || ''] || HUD_LOOK[''], lab = L.label, pw = lab.length * (L.size * 0.72) + 12;
      var val = cell && cell.value && !cell.bare ? fmt(cell.value) : '';
      return svg(tile(L.tile) +
        '<g clip-path="url(#c-tile)"><rect x="5" y="5" width="90" height="50" fill="' + L.sky + '" fill-opacity=".6"/></g>' +
        skyline(L.city, 52) + water(52, L.water) +
        '<path d="M58 60 L80 60 L76 66 L62 66Z" fill="url(#c-white)"' + INK + '/><rect x="64" y="54" width="9" height="6" rx="1" fill="url(#c-white)"' + INK + '/>' +
        '<path d="M60 63 H78" stroke="#c8282f" stroke-width="1.4"/>' +
        '<rect x="' + (50 - pw / 2).toFixed(1) + '" y="' + (L.size > 10 ? 8 : 10) + '" width="' + pw.toFixed(1) + '" height="' + (L.size > 10 ? 16 : 13) + '" rx="' + (L.size > 10 ? 8 : 6.5) + '" fill="' + L.pill + '" fill-opacity=".85" stroke="url(#' + L.pillEdge + ')" stroke-width="1.1"/>' +
        '<text x="50" y="' + (L.size > 10 ? 20.6 : 19.8) + '" text-anchor="middle" font-size="' + L.size + '" font-weight="900" letter-spacing=".04em" fill="' + L.ink + '">' + lab + '</text>' +
        (cell && cell.bare ? '' : val ? txt(val, 88, val.length > 7 ? 13 : 16, 'url(#t-gold)') : txt('RIVER', 88, 12, 'url(#t-white)', 50, '#06313d')), 'sym-hudson');
    },
    // [ART PLACEHOLDER] The river turned ruby: WIN ALL plus a jackpot.
    GOLD: function () {
      return svg(tile('rose') +
        '<circle cx="50" cy="44" r="17" fill="url(#glow-gold)" opacity=".8"/>' +
        skyline('#4a0a22', 50) + water(50, 'url(#c-ruby)') +
        '<path d="M50 30 L58 38 L50 50 L42 38Z" fill="#ff5f8f" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><path d="M42 38 H58 M50 30 L47 38 L50 50 L53 38Z" stroke="#fff" stroke-opacity=".7" stroke-width=".8" fill="none"/>' +
        glint(18, 22, 5) + glint(82, 24, 6) +
        plaque(62, 72, 20) + txt('WIN ALL', 77, 15) +
        txt('JACKPOT', 22, 9.5, 'url(#t-white)', 50, '#4a0a22'), 'sym-gold');
    },
    // [ART PLACEHOLDER] Pilot headset keying the radio: "Mayday, mayday,
    // mayday" (15:27:32). Resets Glide respins.
    MAYDAY: function () {
      var wave = function (r, o) { return '<path d="M' + (66 + r * 0.5) + ' ' + (60 - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + (66 + r * 0.5) + ' ' + (60 + r * 0.4) + '" stroke="#ffe39a" stroke-opacity="' + o + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>'; };
      return svg(tile('alert') +
        '<circle cx="46" cy="40" r="30" fill="url(#glow-gold)" opacity=".3"/>' +
        '<path d="M22 44 Q22 14 46 14 Q70 14 70 44" stroke="url(#c-dark)" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<path d="M24 40 Q24 18 46 18 Q68 18 68 40" stroke="#fff" stroke-opacity=".25" stroke-width="1.2" fill="none"/>' +
        '<rect x="13" y="36" width="16" height="24" rx="7" fill="url(#c-green)"' + INK + '/><rect x="16" y="40" width="5" height="16" rx="2.5" fill="#fff" fill-opacity=".25"/>' +
        '<rect x="63" y="36" width="16" height="24" rx="7" fill="url(#c-green)"' + INK + '/>' +
        '<path d="M25 56 Q28 68 44 66" stroke="url(#c-dark)" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="48" cy="66" rx="5.6" ry="4.2" fill="url(#c-dark)"' + INK + '/>' +
        wave(6, 0.95) + wave(11, 0.7) + wave(16, 0.45) +
        plaque(73, 70, 18) + txt('MAYDAY', 87, 14, 'url(#t-white)', 50, '#5a0a0a'), 'sym-mayday');
    }
  };

  /* Full-body walk-on figure (viewBox 0 0 200 480), natural proportions.
   * [ART PLACEHOLDER] Capt. Sullenberger in the 2009 captain's uniform;
   * measured, upright walk. Not a caricature.
   * Group classes (.leg-*, .arm-*, .sully-head) are animated by CSS. */
  /* Captain's cap, front view, drawn over head(). */
  function capFront() {
    return '<path d="M64 47 Q60 29 100 24 Q140 29 136 47 L131 57 L69 57Z" fill="url(#c-navy)"' + INK + '/>' +
      '<path d="M70 34 Q100 26 130 34" stroke="#fff" stroke-opacity=".18" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M69 50 L131 50 L131 58 L69 58Z" fill="#0d1330"' + INK + '/>' +
      '<path d="M71 54 L129 54" stroke="url(#m-gold)" stroke-width="2.2"/>' +
      '<path d="M68 57 Q100 70 132 57 Q129 64 100 68 Q71 64 68 57Z" fill="#05070f"' + INK + '/>' +
      '<path d="M78 61 Q100 66 122 61" stroke="#fff" stroke-opacity=".25" stroke-width="1.2" fill="none"/>' +
      '<g fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".8"><path d="M100 36 L88 41 L80 40 L88 44 L100 46 L112 44 L120 40 L112 41Z"/><circle cx="100" cy="41.5" r="4.2"/></g>';
  }
  /* Walk-on Captain, facing the player: the standing / talking pose.
   * Parts with classes animate: arm-front (his left, raised for Captain
   * Collect, waving for a hello), arm-back, sully-head. */
  function sullyFigure() {
    var s = ' stroke="' + O + '" stroke-opacity=".85" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
    var cuff = function (x) { return '<g fill="url(#m-gold)"><rect x="' + x + '" y="246" width="20" height="2.4"/><rect x="' + x + '" y="250.5" width="20" height="2.4"/><rect x="' + x + '" y="255" width="20" height="2.4"/></g>'; };
    return '<svg class="sully-svg pose-front" viewBox="0 0 200 480" aria-hidden="true">' +
      '<ellipse cx="100" cy="462" rx="62" ry="9" fill="url(#shadow)"/>' +
      // trousers and shoes
      '<path d="M77 290 L73 440 L97 440 L99.5 300Z" fill="#1e2a5c"' + s + '/><path d="M123 290 L127 440 L103 440 L100.5 300Z" fill="#26377a"' + s + '/>' +
      '<path d="M86 310 L85 432 M114 310 L115 432" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>' +
      '<path d="M66 441 Q66 434 75 434 L96 434 Q100 436 100 445 L100 451 Q100 456 94 456 L68 456 Q61 456 61 450 Q61 445 66 441Z" fill="#0b0f20"' + s + '/>' +
      '<path d="M134 441 Q134 434 125 434 L104 434 Q100 436 100 445 L100 451 Q100 456 106 456 L132 456 Q139 456 139 450 Q139 445 134 441Z" fill="#0b0f20"' + s + '/>' +
      '<path d="M68 441 Q76 438 86 439 M132 441 Q124 438 114 439" stroke="#fff" stroke-opacity=".3" stroke-width="1.6" fill="none"/>' +
      // far arm (his right)
      '<g class="arm arm-back"><path d="M60 130 Q50 192 56 262 L77 262 Q77 198 82 140Z" fill="#1e2a5c"' + s + '/>' + cuff(56) +
      '<path d="M57 262 Q55 276 62 282 Q70 286 76 278 Q79 270 77 262Z" fill="url(#c-skin)"' + s + '/></g>' +
      // jacket
      '<path d="M60 128 Q62 117 82 113 L100 120 L118 113 Q138 117 140 128 L137 214 Q134 238 136 262 L138 300 Q120 307 100 305 Q80 307 62 300 L64 262 Q66 238 63 214Z" fill="url(#c-navy)"' + s + '/>' +
      '<path d="M86 114 L100 158 L114 114Z" fill="url(#c-white)"' + s + '/><path d="M96.6 121 L100 168 L103.4 121 L100 117Z" fill="#141c3c"/>' +
      '<path d="M86 114 L77 198 L100 160Z M114 114 L123 198 L100 160Z" fill="#283a80"' + s + '/>' +
      '<path d="M100 160 L100 302" stroke="' + O + '" stroke-opacity=".5" stroke-width="1.4"/>' +
      '<g fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".9"><circle cx="90" cy="204" r="3.4"/><circle cx="110" cy="204" r="3.4"/><circle cx="90" cy="232" r="3.4"/><circle cx="110" cy="232" r="3.4"/><circle cx="90" cy="260" r="3.4"/><circle cx="110" cy="260" r="3.4"/></g>' +
      '<path d="M107 146 L118 142 L131 140 L121 146 L131 147 L118 150Z" fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".8"/>' +
      '<path d="M70 276 L90 276 M110 276 L130 276" stroke="' + O + '" stroke-opacity=".6" stroke-width="2"/>' +
      '<path d="M64 124 L84 117 L87 124 L67 132Z M136 124 L116 117 L113 124 L133 132Z" fill="#0d1330"' + s + '/>' +
      '<path d="M68 125 L84 119.5 M69 128.6 L85 123 M132 125 L116 119.5 M131 128.6 L115 123" stroke="url(#m-gold)" stroke-width="1.8"/>' +
      '<path d="M68 136 Q66 210 66 290" stroke="#fff" stroke-opacity=".1" stroke-width="5" fill="none"/>' +
      '<g class="sully-head"><g transform="translate(100 78) scale(1.42)">' + head() + '</g><g transform="translate(100 0) scale(.92 .96) translate(-100 -3)">' + capFront() + '</g></g>' +
      // near arm (his left)
      '<g class="arm arm-front"><path d="M140 130 Q150 192 144 262 L123 262 Q123 198 118 140Z" fill="#26377a"' + s + '/>' + cuff(124) +
      '<path d="M143 262 Q145 276 138 282 Q130 286 124 278 Q121 270 123 262Z" fill="url(#c-skin)"' + s + '/></g>' +
      '</svg>';
  }

  /* The same Captain in profile, facing right, for walking: jointed legs
   * (hip, knee, ankle) and arms (shoulder, elbow) driven by CSS. Mirrored
   * with .flip to walk left. */
  function sullyWalker() {
    var s = ' stroke="' + O + '" stroke-opacity=".85" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
    function leg(x, side, fill) {
      return '<g transform="translate(' + x + ' 288)"><g class="sw-th ' + side + '">' +
        '<path d="M-15 -4 Q0 -8 15 -4 L12 84 L-11 84Z" fill="' + fill + '"' + s + '/>' +
        '<g transform="translate(0.5 82)"><g class="sw-sh ' + side + '">' +
        '<path d="M-11.5 -2 L11.5 -2 L9.5 72 L-9.5 72Z" fill="' + fill + '"' + s + '/>' +
        '<g transform="translate(0 71)"><g class="sw-ft ' + side + '">' +
        '<path d="M-12 -5 L9 -5 Q27 -3 30 5 Q31 10 26 11 L-12 11 Q-15 4 -12 -5Z" fill="#0b0f20"' + s + '/>' +
        '<path d="M2 -2 Q18 -1 26 4" stroke="#fff" stroke-opacity=".3" stroke-width="1.6" fill="none"/>' +
        '</g></g></g></g></g></g>';
    }
    function arm(x, side, fill) {
      return '<g transform="translate(' + x + ' 132)"><g class="sw-ua ' + side + '">' +
        '<path d="M-12 -8 Q-14 30 -10 70 L10 70 Q13 30 12 -8 Q0 -14 -12 -8Z" fill="' + fill + '"' + s + '/>' +
        '<g transform="translate(0 66)"><g class="sw-fa ' + side + '">' +
        '<path d="M-10 0 L10 0 L8.5 58 L-8.5 58Z" fill="' + fill + '"' + s + '/>' +
        '<g fill="url(#m-gold)"><rect x="-8.6" y="43" width="17.2" height="2.2"/><rect x="-8.6" y="47.2" width="17.2" height="2.2"/><rect x="-8.6" y="51.4" width="17.2" height="2.2"/></g>' +
        '<path d="M-8 57 Q-10 70 -2 74 Q7 76 9 66 Q10 60 8 57Z" fill="url(#c-skin)"' + s + '/>' +
        '</g></g></g></g>';
    }
    return '<svg class="sully-svg pose-walk" viewBox="0 0 200 480" aria-hidden="true">' +
      '<ellipse cx="104" cy="462" rx="54" ry="8" fill="url(#shadow)"/>' +
      '<g class="sw-body">' +
      arm(100, 'far', '#17214a') + leg(98, 'far', '#17214a') +
      '<g transform="rotate(3 104 290)">' +
      // neck, jacket
      '<path d="M96 98 L111 98 L112 124 L95 124Z" fill="url(#c-skin)"' + s + '/>' +
      '<path d="M86 118 Q104 110 120 116 Q131 122 131 150 L129 214 Q127 244 131 300 Q104 307 78 300 Q81 252 81 214 Q76 160 82 128Z" fill="url(#c-navy)"' + s + '/>' +
      '<path d="M116 116 L128 128 L121 136Z" fill="url(#c-white)"' + s + '/><path d="M122 126 L126 166 L129 132Z" fill="#141c3c"/>' +
      '<path d="M127 136 Q123 200 126 300" stroke="' + O + '" stroke-opacity=".55" stroke-width="1.6" fill="none"/>' +
      '<g fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".9"><circle cx="122" cy="204" r="3.2"/><circle cx="122" cy="232" r="3.2"/><circle cx="122" cy="260" r="3.2"/></g>' +
      '<path d="M106 146 L116 142 L127 141 L118 146 L126 147 L116 150Z" fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".8"/>' +
      '<path d="M84 128 Q80 200 82 296" stroke="#fff" stroke-opacity=".1" stroke-width="5" fill="none"/>' +
      '<path d="M90 120 L112 116 L113 123 L91 128Z" fill="#0d1330"' + s + '/><path d="M93 121.6 L111 118.3 M93.6 125 L111.6 121.6" stroke="url(#m-gold)" stroke-width="1.6"/>' +
      // head in profile
      '<g class="sw-head">' +
      '<path d="M100 48 Q122 46 126 64 L127 71 Q128 75 131 79 L134.5 84 Q134 87.5 128.5 87.5 L128 92 Q129.5 96 126 99.5 L124 103 Q118 109.5 108 108.5 Q98 107.5 94 100 Q86 96 85 80 Q84 56 100 48Z" fill="url(#c-skin)"' + INK + '/>' +
      '<path d="M86 64 Q84 50 100 47 Q116 46 123 56 Q110 57 104 62 Q99 67 98.5 75 Q96 70 92.5 74 Q90.5 82 92.5 92 Q86 90 85.4 80Z" fill="url(#c-hair)"' + INK + '/>' +
      '<ellipse cx="100" cy="80" rx="5" ry="7.6" fill="url(#c-skin)"' + INK + '/><path d="M101 76 Q98 80 101 84" stroke="#b97a5a" stroke-width="1.1" fill="none"/>' +
      '<path d="M112 68.5 Q118 66 124 68.5" stroke="#e8ebf0" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M112 68.5 Q118 66 124 68.5" stroke="#8d95a3" stroke-width=".7" fill="none"/>' +
      '<path d="M116 74 Q119.5 72 123 74 Q119.5 76 116 74Z" fill="#fff"/><circle cx="120.6" cy="74" r="1.5" fill="#4f6b84"/><circle cx="121" cy="74" r=".7" fill="#111"/>' +
      '<path d="M115.5 73.6 Q119.5 71 123.5 73.6" stroke="#3a2a24" stroke-width=".9" fill="none"/>' +
      '<path d="M117 89.5 Q124 85.5 131.5 88 Q131 93.5 124 93.6 Q118.6 93.6 117 89.5Z" fill="url(#c-hair)" stroke="#8d95a3" stroke-width=".7"/>' +
      '<path d="M121.5 98 Q124.5 98.6 127 97.4" stroke="#9c5a45" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
      '<path d="M104 96 Q110 104 118 104" stroke="#c48262" stroke-opacity=".45" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      // cap in profile
      '<path d="M83 58 Q80 38 104 33 Q124 31 130 42 L127 61 L84 61Z" fill="url(#c-navy)"' + INK + '/>' +
      '<path d="M84 53.5 L128 53.5 L127.4 61.5 L84.4 61.5Z" fill="#0d1330"' + INK + '/><path d="M85 57.5 L127.6 57.5" stroke="url(#m-gold)" stroke-width="2"/>' +
      '<path d="M119 61 Q131 59.5 141 64.5 Q132 68.5 119 66Z" fill="#05070f"' + INK + '/>' +
      '<g fill="url(#m-gold)" stroke="#5a3a08" stroke-width=".7"><path d="M124 42 L116 45 L119 47.5 L126 48Z"/><circle cx="125.5" cy="45" r="3"/></g>' +
      '</g></g>' +
      leg(106, 'near', '#26377a') + arm(108, 'near', '#26377a') +
      '</g></svg>';
  }

  /* Head-and-shoulders crop of the walk-on figure, for the Captain cut-in. */
  function sullyBust() {
    return sullyFigure().replace('class="sully-svg pose-front" viewBox="0 0 200 480"', 'class="sully-bust" viewBox="32 12 136 198"');
  }

  /* Hudson ferry in profile, nose right, about 124 x 80 around (0,0):
   * the boat for the Ferry Run map. */
  function ferryBoat() {
    var k = ' stroke="' + O + '" stroke-width="1.6" stroke-linejoin="round"', win = '';
    for (var x = -40; x <= 34; x += 9.5) win += '<rect x="' + x + '" y="-12" width="6.5" height="7" rx="1.4" fill="#1d3f74"/>';
    for (x = -16; x <= 14; x += 8) win += '<rect x="' + x + '" y="-28" width="5.5" height="5.5" rx="1.2" fill="#1d3f74"/>';
    return '<g class="ferry-boat">' +
      '<path d="M-2 -46 L-2 -32 M-2 -46 L10 -42 L-2 -39" stroke="' + O + '" stroke-width="1.8" fill="#e8412f"/>' +
      '<path d="M-22 -32 L16 -32 Q25 -32 27 -24 L28 -18 L-23 -18Z" fill="#f6f8fb"' + k + '/>' +
      '<path d="M-46 -18 L36 -18 Q46 -18 49 -8 L51 4 L-47 4Z" fill="#f2f5f9"' + k + '/>' + win +
      '<path d="M-62 4 L60 4 Q70 4 66 12 L55 30 L-54 30 Q-62 26 -62 4Z" fill="#ffffff"' + k + '/>' +
      '<path d="M-61 13 L64 13 L60.5 19.5 L-59 19.5Z" fill="#1f5fbf"/>' +
      '<path d="M-56 24 L58 24 L55 30 L-54 30Z" fill="#e8672a"/>' +
      '<path d="M-58 9 L62 9" stroke="#9fb3cc" stroke-width="1.2"/>' +
      '</g>';
  }
  /* Life ring, as the Rescue Wheel's rim: red and white bands between r0
   * and r1 with a rope round the middle. */
  function lifeRing(r0, r1, bands) {
    var out = '', n = bands || 8;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
      var P = function (r, a) { return (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2); };
      out += '<path d="M' + P(r0, a0) + ' L' + P(r1, a0) + ' A' + r1 + ' ' + r1 + ' 0 0 1 ' + P(r1, a1) + ' L' + P(r0, a1) + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + P(r0, a0) + 'Z" fill="' + (i % 2 ? '#f4efe6' : '#e2402f') + '" stroke="' + O + '" stroke-width="1.4"/>';
    }
    var rm = (r0 + r1) / 2;
    return out + '<circle r="' + rm + '" fill="none" stroke="#caa66a" stroke-width="2.6" stroke-dasharray="7 4"/>' +
      '<circle r="' + (r1 - 2) + '" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6"/>';
  }

  /* Small airliner sprite (nose right) that carries a plane's value to the
   * Captain during Captain Collect. */
  function miniJet() {
    var k = ' stroke="#1b2440" stroke-width="1.6" stroke-linejoin="round"';
    return '<svg class="mini-jet" viewBox="-50 -24 100 48" aria-hidden="true">' +
      '<path d="M2 -2 L-12 -15 L-6 -15 L12 -3Z" fill="#c9d3e0"' + k + '/>' +
      '<path d="M-44 0 Q-46 -6 -38 -6 L27 -6 Q40 -6 47 0 Q40 6 27 6 L-36 6 Q-44 6 -44 0Z" fill="#f4f7fb"' + k + '/>' +
      '<path d="M-33 -6 L-44 -22 L-37 -22 L-22 -6Z" fill="#d22f36"' + k + '/>' +
      '<path d="M-40 2 L38 2" stroke="#c8282f" stroke-width="1.6"/>' +
      '<path d="M34 -4.5 Q39 -3.8 42 -1.4 L35 -1.4Z" fill="#1b2440"/>' +
      '<path d="M-28 -2.2 L26 -2.2" stroke="#22304f" stroke-width="2" stroke-dasharray="2 2.4"/>' +
      '<path d="M-2 3 L-20 20 L-12 20 L14 4Z" fill="#c9d3e0"' + k + '/>' +
      '<path d="M-8 7 L4 7 Q7 10 4 13 L-8 13 Q-10 10 -8 7Z" fill="#aab6c8"' + k + '/>' +
      '</svg>';
  }

  /* Canvas airliner for the cinematics: A320-family shape, white with a red
   * fin, soft shading, thin ink edge. Nose right. [ART PLACEHOLDER] */
  function drawAirliner(ctx, x, y, scale, angle, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(20,26,48,.75)'; ctx.lineWidth = 0.7;
    function shape(pts, fill) { ctx.beginPath(); pts(); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
    var metal = ctx.createLinearGradient(0, -4, 0, 14); metal.addColorStop(0, '#e9eef5'); metal.addColorStop(1, '#8592a6');
    shape(function () { ctx.moveTo(2, -2); ctx.lineTo(-10, -12); ctx.lineTo(-6, -12); ctx.lineTo(11, -2.5); }, metal);
    var g = ctx.createLinearGradient(0, -6, 0, 6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#dde4ee'); g.addColorStop(1, '#9aa7b9');
    shape(function () { ctx.moveTo(-42, 0); ctx.quadraticCurveTo(-44, -5, -36, -5); ctx.lineTo(25, -5); ctx.quadraticCurveTo(37, -5, 42, -0.5); ctx.quadraticCurveTo(38, 4.8, 26, 5); ctx.lineTo(-34, 5); ctx.quadraticCurveTo(-41, 4.6, -42, 0); }, g);
    var fin = ctx.createLinearGradient(-44, -20, -24, -4); fin.addColorStop(0, '#e2453f'); fin.addColorStop(1, '#8e161c');
    shape(function () { ctx.moveTo(-33, -4.8); ctx.lineTo(-42, -20); ctx.lineTo(-36.5, -20); ctx.lineTo(-23, -4.8); }, fin);
    ctx.fillStyle = '#c8282f'; ctx.fillRect(-39, 1.4, 77, 0.9);
    ctx.fillStyle = '#1b2440'; ctx.beginPath(); ctx.moveTo(33, -4); ctx.quadraticCurveTo(37.6, -3.4, 39.6, -1.4); ctx.lineTo(34, -1.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22304f';
    for (var wx = -27; wx <= 25; wx += 3.6) ctx.fillRect(wx, -2.6, 1.5, 1.9);
    shape(function () { ctx.moveTo(-1, 2); ctx.lineTo(-18, 17); ctx.lineTo(-12, 17); ctx.lineTo(12, 3.5); }, metal);
    shape(function () { ctx.moveTo(-36, 0.6); ctx.lineTo(-45, 6); ctx.lineTo(-41, 6); ctx.lineTo(-31, 1.4); }, metal);
    if (opts.engines) {
      var eg = ctx.createRadialGradient(-12, 8.5, 0, -12, 8.5, 12);
      eg.addColorStop(0, 'rgba(255,230,150,.95)'); eg.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(-14, 8.5, 12, 0, Math.PI * 2); ctx.fill();
    }
    shape(function () { ctx.moveTo(-8, 6); ctx.lineTo(4, 6); ctx.quadraticCurveTo(6.5, 8.6, 4, 11.2); ctx.lineTo(-8, 11.2); ctx.quadraticCurveTo(-10, 8.6, -8, 6); }, metal);
    ctx.fillStyle = '#1b2440'; ctx.beginPath(); ctx.ellipse(4.6, 8.6, 1.1, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function goose(size) {
    return '<svg viewBox="-50 -45 100 90" width="' + size + '" height="' + size + '" class="flock-goose">' + gooseShape('wing') + '</svg>';
  }

  /* ------------------------------------------------------- bitmap cache
   * Reel symbols are pre-rendered once to bitmaps (SVG -> canvas -> PNG) so
   * a reel strip paints instantly: the art is on screen the moment the reel
   * moves and lands with it. Bet-dependent values (plane and river values)
   * are drawn on top as a small text-only overlay. Falls back to inline SVG
   * until (or if) a bitmap is ready. */
  var FONT = '"Avenir Next Condensed", "Futura", "Franklin Gothic Medium", "Arial Narrow", "Roboto Condensed", "Trebuchet MS", sans-serif';
  var DEFS_INNER = DEFS.slice(DEFS.indexOf('<defs>'), DEFS.indexOf('</defs>') + 7);
  var CACHE = {}, PENDING = {}, PX = 288;
  function variant(sym, cell) {
    cell = cell || {};
    if (sym === 'PLANE') return cell.jp ? { key: 'PLANE:' + cell.jp, cell: { jp: cell.jp } } : { key: 'PLANE', cell: { bare: true }, val: cell.value != null };
    if (sym === 'HUDSON') { var v = !!cell.value; return { key: 'HUDSON:' + (cell.effect || '') + (v ? ':v' : ''), cell: { effect: cell.effect, value: v ? 1 : 0, bare: v }, val: v }; }
    if (sym === 'GOOSE' && cell.color) return { key: 'GOOSE:' + cell.color, cell: { color: cell.color } };
    return { key: SYMBOL_ART[sym] ? sym : 'QRH', cell: {} };
  }
  function standalone(markup) {
    var open = markup.indexOf('>') + 1;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + PX + '" height="' + PX + '" viewBox="0 0 100 100" font-family=\'' + FONT.replace(/"/g, '') + '\'>' +
      DEFS_INNER + markup.slice(open);
  }
  function rasterize(key, sym, cell) {
    if (CACHE[key] || PENDING[key]) return PENDING[key] || Promise.resolve();
    var svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(standalone(SYMBOL_ART[sym](cell, String)));
    PENDING[key] = new Promise(function (done) {
      var im = new Image();
      im.onload = function () {
        // Short blob: URLs keep reel strips cheap to build: a 120 KB data:
        // URL in every cell made each spin's strip take ~100 ms to parse.
        var finish = function (url) {
          var out = new Image();
          out.src = url;
          var ready = function () { CACHE[key] = url; delete PENDING[key]; done(); };
          if (out.decode) out.decode().then(ready, ready); else out.onload = ready;
          CACHE['img:' + key] = out; // keep the decoded image alive
        };
        var cv;
        try {
          cv = document.createElement('canvas'); cv.width = cv.height = PX;
          var c2 = cv.getContext('2d');
          c2.shadowColor = 'rgba(0,0,0,.55)'; c2.shadowBlur = PX * 0.03; c2.shadowOffsetY = PX * 0.02;
          c2.drawImage(im, 0, 0, PX, PX);
        } catch (e) { return finish(svgUrl); /* older Safari: keep the SVG image */ }
        var dataUrl = function () { try { return cv.toDataURL('image/png'); } catch (e) { return svgUrl; } };
        if (cv.toBlob && window.URL && URL.createObjectURL) {
          try {
            cv.toBlob(function (b) { finish(b ? URL.createObjectURL(b) : dataUrl()); }, 'image/png');
            return;
          } catch (e) { /* tainted canvas: fall through */ }
        }
        finish(dataUrl());
      };
      im.onerror = function () { delete PENDING[key]; done(); };
      im.src = svgUrl;
    });
    return PENDING[key];
  }
  // Value overlay: text only, same 100x100 box as the art.
  function overlay(sym, cell, fmt) {
    var t = fmt(cell.value);
    if (sym === 'PLANE') return '<svg class="sym-ov" viewBox="0 0 100 100" aria-hidden="true">' + txt(t, 85, t.length > 7 ? 14 : 17) + '</svg>';
    return '<svg class="sym-ov" viewBox="0 0 100 100" aria-hidden="true">' + txt(t, 88, t.length > 7 ? 13 : 16, 'url(#t-gold)') + '</svg>';
  }
  // Fast reel/board symbol: cached bitmap plus value overlay.
  function cellArt(sym, cell, fmt) {
    var v = variant(sym, cell);
    if (!CACHE[v.key]) { rasterize(v.key, SYMBOL_ART[sym] ? sym : 'QRH', v.cell); return (SYMBOL_ART[sym] || SYMBOL_ART.QRH)(cell, fmt || String); }
    return '<div class="sym-svg sym-box"><img class="sym-img" src="' + CACHE[v.key] + '" alt="" draggable="false">' + (v.val ? overlay(sym, cell, fmt || String) : '') + '</div>';
  }
  function prepare() {
    var jobs = [];
    Object.keys(SYMBOL_ART).forEach(function (k) { if (k !== 'PLANE' && k !== 'HUDSON') jobs.push(rasterize(k, k, {})); });
    jobs.push(rasterize('PLANE', 'PLANE', { bare: true }));
    Object.keys(BAND).forEach(function (k) { jobs.push(rasterize('GOOSE:' + k, 'GOOSE', { color: k })); });
    Object.keys(root.HH_CONFIG.jackpots).forEach(function (j) { jobs.push(rasterize('PLANE:' + j, 'PLANE', { jp: j })); });
    ['DOUBLE', 'UPGRADE', 'COLLECT', ''].forEach(function (e) {
      jobs.push(rasterize('HUDSON:' + e, 'HUDSON', { effect: e || undefined }));
      jobs.push(rasterize('HUDSON:' + e + ':v', 'HUDSON', { effect: e || undefined, value: 1, bare: true }));
    });
    return Promise.all(jobs);
  }

  var ART = {
    DEFS: DEFS,
    cell: cellArt,
    prepare: prepare,
    ready: function () { return Object.keys(CACHE).filter(function (k) { return k.indexOf('img:') !== 0; }).length; },
    symbol: function (sym, cell, fmt) { return (SYMBOL_ART[sym] || SYMBOL_ART.QRH)(cell, fmt || String); },
    sullyFigure: sullyFigure, sullyWalker: sullyWalker, ferryBoat: ferryBoat, lifeRing: lifeRing, sullyBust: sullyBust, miniJet: miniJet,
    portrait: function () { return '<svg viewBox="0 0 100 100" class="portrait-svg sym-svg illus"><g transform="translate(50 42) scale(1.05)">' + bust() + '</g></svg>'; },
    drawAirliner: drawAirliner,
    goose: goose,
    // Big flying goose for the fly-through, glowing in a flock colour.
    bandedGoose: function (color, size) {
      var col = BAND[color];
      return '<svg viewBox="-50 -45 100 90" width="' + size + '" height="' + size + '" class="flock-goose">' +
        (col ? '<circle r="34" fill="' + col[0] + '" fill-opacity=".35"/>' : '') + gooseShape('wing') + (col ? gem(-6, 2, 7, col) : '') + '</svg>';
    },
    flockBird: flockBird,
    gem: function (color, size) { return '<svg viewBox="0 0 40 40" width="' + size + '" height="' + size + '" aria-hidden="true">' + gem(20, 21, 13, BAND[color] || BAND.BLUE) + '</svg>'; },
    airliner: function (w) { return '<svg viewBox="-52 -32 104 60" width="' + w + '" class="fly-plane" aria-hidden="true">' + airliner() + '</svg>'; },
    skylineSvg: function () {
      // Background skyline across the stage (generic, unbranded), lit windows.
      var s = '<svg viewBox="0 0 1000 200" preserveAspectRatio="none" class="bg-skyline-svg">', x = 0, i = 0;
      var cols = ['#1c2748', '#222f57', '#18213e'];
      while (x < 1000) {
        var w = 18 + ((i * 37) % 30), h = 30 + ((i * 53) % 110) + (x > 380 && x < 520 ? 40 : 0);
        s += '<rect x="' + x + '" y="' + (200 - h) + '" width="' + w + '" height="' + h + '" fill="' + cols[i % 3] + '"/>';
        s += '<rect x="' + x + '" y="' + (200 - h) + '" width="2" height="' + h + '" fill="#fff" fill-opacity=".06"/>';
        if (i % 2) for (var wy = 200 - h + 8; wy < 192; wy += 9) for (var wx2 = x + 4; wx2 < x + w - 4; wx2 += 6) if ((wx2 + wy + i) % 7 > 2) s += '<rect x="' + wx2 + '" y="' + wy + '" width="3" height="3" fill="#ffd98a" opacity="' + (0.25 + ((i + wy) % 5) / 10) + '"/>';
        x += w + 2; i++;
      }
      return s + '</svg>';
    }
  };

  root.HH_ART = ART;
})(window);
