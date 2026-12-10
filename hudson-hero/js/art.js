/* =============================================================================
 * HUDSON HERO — art.js  (cartoon style)
 * -----------------------------------------------------------------------------
 * Bold cartoon symbols: thick dark outlines, candy-bright tiles, glossy
 * highlights, chunky shapes and outlined bubbly lettering. Everything is
 * inline SVG / Canvas, so the game stays a single file.
 *
 * Every piece is marked [ART PLACEHOLDER] and can be swapped for a rendered
 * asset by returning an <img> (or <video>/<canvas>) at the same square size:
 *
 *   ART.symbol('CAP')  ->  '<img src="assets/symbols/cap.webp" alt="">'
 *
 * Sully is drawn as a friendly, dignified cartoon: calm, kind, competent.
 * Never a caricature or the butt of the joke.
 * ========================================================================== */
(function (root) {
  'use strict';
  var O = '#1d1538';   // outline ink
  var SW = 3.2;        // outline width

  function lg(id, stops, x2, y2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 || 0) + '" y2="' + (y2 == null ? 1 : y2) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</linearGradient>';
  }
  var DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    lg('c-blue', [[0, '#8fe0ff'], [1, '#2f86e6']]) +
    lg('c-orange', [[0, '#ffe58a'], [1, '#ff9420']]) +
    lg('c-purple', [[0, '#c7a2ff'], [1, '#6b3fe0']]) +
    lg('c-sky', [[0, '#d6f2ff'], [1, '#86cdf7']]) +
    lg('c-navy', [[0, '#4f6fd0'], [1, '#22337f']]) +
    lg('c-pink', [[0, '#ffb3dc'], [1, '#e04c99']]) +
    lg('c-teal', [[0, '#7ff5e4'], [1, '#14a0b8']]) +
    lg('c-gold', [[0, '#fff6b8'], [0.45, '#ffcf3a'], [1, '#e08a00']]) +
    lg('c-green', [[0, '#a4f7b8'], [1, '#22a85a']]) +
    lg('c-red', [[0, '#ff9b8a'], [1, '#e0383a']]) +
    lg('c-white', [[0, '#ffffff'], [1, '#d9e4f2']]) +
    lg('c-yellow', [[0, '#fff58a'], [1, '#ffbf14']]) +
    lg('c-brown', [[0, '#c99a6a'], [1, '#7f5634']]) +
    lg('c-water', [[0, '#6fd6ff'], [1, '#1f78c8']]) +
    lg('c-grey', [[0, '#dfe6f0'], [1, '#8a97ad']]) +
    lg('c-skin', [[0, '#ffe0c7'], [1, '#f2b48c']]) +
    lg('c-night', [[0, '#3b4a8f'], [1, '#141d45']]) +
    '<clipPath id="c-tile"><rect x="7" y="7" width="86" height="86" rx="18"/></clipPath>' +
    '<radialGradient id="c-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
    '</defs></svg>';

  function svg(body, cls) { return '<svg class="sym-svg cartoon ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + body + '</svg>'; }
  // Rounded "sticker" tile with an outline and a gloss band.
  function tile(fill) {
    return '<rect x="5" y="5" width="90" height="90" rx="20" fill="url(#' + fill + ')" stroke="' + O + '" stroke-width="4"/>' +
      '<path d="M15 14 Q50 6 85 14 Q88 26 84 30 Q50 22 16 30 Q12 24 15 14Z" fill="#fff" opacity=".28"/>';
  }
  // Outlined bubbly text.
  function txt(s, y, size, fill, x) {
    return '<text x="' + (x || 50) + '" y="' + y + '" text-anchor="middle" font-size="' + size + '" font-weight="900" fill="' + (fill || '#fff') +
      '" stroke="' + O + '" stroke-width="' + Math.max(2.4, size / 5) + '" stroke-linejoin="round" paint-order="stroke">' + s + '</text>';
  }
  function spark(x, y, r, fill) {
    return '<path d="M' + x + ' ' + (y - r) + ' Q' + (x + r * 0.18) + ' ' + (y - r * 0.18) + ' ' + (x + r) + ' ' + y + ' Q' + (x + r * 0.18) + ' ' + (y + r * 0.18) + ' ' + x + ' ' + (y + r) +
      ' Q' + (x - r * 0.18) + ' ' + (y + r * 0.18) + ' ' + (x - r) + ' ' + y + ' Q' + (x - r * 0.18) + ' ' + (y - r * 0.18) + ' ' + x + ' ' + (y - r) + 'Z" fill="' + (fill || '#fff') + '"/>';
  }
  var S = ' stroke="' + O + '" stroke-width="' + SW + '" stroke-linejoin="round" stroke-linecap="round"';

  /* Chubby cartoon airliner, nose right, centred at 0,0, ~84 wide.
   * [ART PLACEHOLDER] Fictional livery; no airline branding. */
  function airliner(tail) {
    return '<path d="M-6 2 L-24 22 L-12 22 L12 4Z" fill="url(#c-grey)"' + S + '/>' +                       // far wing
      '<path d="M-42 -2 Q-44 -12 -34 -12 L26 -12 Q44 -12 46 0 Q44 12 26 12 L-34 12 Q-44 12 -42 -2Z" fill="url(#c-white)"' + S + '/>' +
      '<path d="M-34 -10 L-44 -32 L-30 -32 L-18 -10Z" fill="' + (tail || '#ff5d5d') + '"' + S + '/>' +   // tail fin
      '<path d="M32 -9 Q40 -8 43 -2 L34 -2 Z" fill="#2d3a6b" stroke="' + O + '" stroke-width="2" stroke-linejoin="round"/>' + // cockpit glass
      '<g fill="#5bb8ff" stroke="' + O + '" stroke-width="1.4">' + [-26, -17, -8, 1, 10, 19].map(function (x) { return '<circle cx="' + x + '" cy="-3" r="2.6"/>'; }).join('') + '</g>' +
      '<path d="M-38 4 L40 4" stroke="' + (tail || '#ff5d5d') + '" stroke-width="2.4"/>' +
      '<path d="M-4 4 L-22 26 L-8 26 L14 6Z" fill="url(#c-grey)"' + S + '/>' +                         // near wing
      '<rect x="-12" y="12" width="18" height="9" rx="4.5" fill="url(#c-grey)"' + S + '/>' +             // engine
      '<path d="M-28 -9 Q-10 -12 20 -10" stroke="#fff" stroke-width="2.4" fill="none" opacity=".9"/>';   // shine
  }

  /* Cartoon Canada goose (the antagonist, but cute): big eye, cross brow. */
  function gooseShape() {
    return '<g>' +
      '<path d="M-30 6 L-40 0 L-38 12Z" fill="#2a2530"' + S + '/>' +                                     // tail
      '<ellipse cx="-6" cy="8" rx="26" ry="15" fill="url(#c-brown)"' + S + '/>' +                       // body
      '<ellipse cx="-4" cy="14" rx="16" ry="7" fill="#f3e6cf"/>' +                                       // belly
      '<path d="M-14 2 Q-34 -30 -6 -30 Q2 -14 4 0Z" fill="#8a5f3a"' + S + '/>' +                         // wing up
      '<path d="M-18 -12 Q-10 -14 -6 -20 M-16 -4 Q-6 -6 -2 -12" stroke="' + O + '" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M14 4 Q24 -6 22 -22" stroke="' + O + '" stroke-width="12" fill="none" stroke-linecap="round"/>' +
      '<path d="M14 4 Q24 -6 22 -22" stroke="#2a2530" stroke-width="6.5" fill="none" stroke-linecap="round"/>' + // neck
      '<ellipse cx="25" cy="-26" rx="10" ry="8" fill="#2a2530"' + S + '/>' +                             // head
      '<path d="M19 -22 Q23 -16 29 -20 Q25 -21 21 -26Z" fill="#fff"/>' +                                 // chinstrap
      '<path d="M33 -28 L44 -25 L33 -21Z" fill="#2a2530"' + S + '/>' +                                   // bill
      '<circle cx="27" cy="-29" r="4.2" fill="#fff" stroke="' + O + '" stroke-width="1.6"/><circle cx="28.4" cy="-28.6" r="2" fill="' + O + '"/>' +
      '<path d="M22 -35 L32 -32" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +            // brow
      '<path d="M-8 22 L-10 30 M2 22 L2 30" stroke="#ff9a3c" stroke-width="3" stroke-linecap="round"/>' +
      '</g>';
  }

  /* Friendly cartoon Captain bust (COLLECT symbol, loading screen).
   * [ART PLACEHOLDER] Respectful likeness: white hair, white moustache,
   * calm eyes, 2009 captain's uniform. */
  function bust() {
    return '<g>' +
      '<path d="M-36 60 Q-36 30 -12 26 L12 26 Q36 30 36 60Z" fill="url(#c-navy)"' + S + '/>' +
      '<path d="M-10 26 L0 46 L10 26Z" fill="#fff"' + S + '/>' +
      '<path d="M-3 30 L0 50 L3 30Z" fill="#2b3566"/>' +
      '<path d="M-30 34 L-16 34 M30 34 L16 34" stroke="url(#c-gold)" stroke-width="4"/>' +
      '<path d="M8 40 C12 38 16 38 20 39 C16 41 12 42 9 43Z" fill="url(#c-gold)" stroke="' + O + '" stroke-width="1"/>' +
      '<rect x="-7" y="14" width="14" height="13" fill="url(#c-skin)"' + S + '/>' +
      '<ellipse cx="-19" cy="2" rx="4" ry="6" fill="url(#c-skin)"' + S + '/><ellipse cx="19" cy="2" rx="4" ry="6" fill="url(#c-skin)"' + S + '/>' +
      '<ellipse cx="0" cy="0" rx="19" ry="21" fill="url(#c-skin)"' + S + '/>' +
      '<path d="M-19 -2 Q-22 -24 0 -24 Q22 -24 19 -2 Q16 -14 4 -15 Q-6 -10 -14 -14 Q-17 -10 -19 -2Z" fill="url(#c-white)"' + S + '/>' +
      '<path d="M-9 -5 Q-6 -7 -3 -5 M3 -5 Q6 -7 9 -5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<g fill="' + O + '"><ellipse cx="-6" cy="0" rx="2.2" ry="2.6"/><ellipse cx="6" cy="0" rx="2.2" ry="2.6"/></g>' +
      '<g fill="#fff"><circle cx="-5.2" cy="-1" r=".8"/><circle cx="6.8" cy="-1" r=".8"/></g>' +
      '<path d="M0 2 Q-2 7 1 8" stroke="#c98a6a" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M-12 12 Q-6 7 0 9.5 Q6 7 12 12 Q7 16.5 0 14 Q-7 16.5 -12 12Z" fill="#fff" stroke="' + O + '" stroke-width="1.6" stroke-linejoin="round"/>' + // moustache
      '<path d="M-4 16 Q0 18 4 16" stroke="#a5624a" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '</g>';
  }

  function skyline(color, base) {
    var xs = [8, 16, 23, 32, 40, 47, 56, 63, 71, 79, 86], hs = [12, 20, 14, 28, 18, 34, 22, 15, 26, 13, 18], s = '<g fill="' + color + '" stroke="' + O + '" stroke-width="2" stroke-linejoin="round">';
    xs.forEach(function (x, i) { s += '<rect x="' + x + '" y="' + (base - hs[i]) + '" width="' + (i % 3 === 1 ? 7 : 8) + '" height="' + hs[i] + '" rx="1"/>'; });
    return s + '</g>';
  }
  function waves(y, fill) {
    return '<g clip-path="url(#c-tile)"><path d="M5 ' + y + ' q7.5 -6 15 0 t15 0 t15 0 t15 0 t15 0 t15 0 L95 95 L5 95Z" fill="' + fill + '" stroke="' + O + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M12 ' + (y + 9) + ' q4 -3 8 0 M42 ' + (y + 12) + ' q4 -3 8 0 M70 ' + (y + 8) + ' q4 -3 8 0" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/></g>';
  }

  var SYMBOL_ART = {
    // [ART PLACEHOLDER] Quick Reference Handbook clipboard with big green checks.
    QRH: function () {
      var check = function (y) { return '<path d="M33 ' + y + ' l5 5 l10 -11" stroke="' + O + '" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 ' + y + ' l5 5 l10 -11" stroke="#3fd46e" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'; };
      return svg(tile('c-blue') +
        '<rect x="25" y="18" width="50" height="62" rx="8" fill="url(#c-white)"' + S + '/>' +
        '<rect x="37" y="12" width="26" height="12" rx="5" fill="url(#c-grey)"' + S + '/>' +
        check(36) + check(52) + check(68) +
        '<g fill="#b9c4d6"><rect x="52" y="33" width="16" height="5" rx="2.5"/><rect x="52" y="49" width="16" height="5" rx="2.5"/><rect x="52" y="65" width="12" height="5" rx="2.5"/></g>' +
        txt('QRH', 92, 13));
    },
    // [ART PLACEHOLDER] Chunky gold pilot wings with a red star badge.
    WNG: function () {
      var wing = '<path d="M44 48 C34 36 18 32 8 36 C12 40 14 42 18 44 C13 46 11 48 11 52 C17 54 22 55 26 55 C22 57 20 59 20 62 C30 62 38 58 44 54Z" fill="url(#c-gold)"' + S + '/>' +
        '<path d="M16 41 L34 44 M18 50 L36 51 M24 58 L38 56" stroke="#c07a00" stroke-width="2" stroke-linecap="round"/>';
      return svg(tile('c-blue') + wing + '<g transform="translate(100 0) scale(-1 1)">' + wing + '</g>' +
        '<circle cx="50" cy="50" r="13" fill="url(#c-red)"' + S + '/>' + spark(50, 50, 8, '#fff') +
        txt('WINGS', 88, 13));
    },
    // [ART PLACEHOLDER] Attitude indicator ball with a yellow aircraft chevron.
    ATT: function () {
      return svg(tile('c-blue') +
        '<clipPath id="c-attclip"><circle cx="50" cy="45" r="27"/></clipPath>' +
        '<g clip-path="url(#c-attclip)" transform="rotate(-14 50 45)"><rect x="10" y="0" width="80" height="45" fill="#4cb8ff"/><rect x="10" y="45" width="80" height="50" fill="#c27a3a"/>' +
        '<line x1="10" y1="45" x2="90" y2="45" stroke="#fff" stroke-width="3"/><path d="M41 36 H59 M44 28 H56" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>' +
        '<circle cx="50" cy="45" r="27" fill="none" stroke="' + O + '" stroke-width="5"/><circle cx="50" cy="45" r="29.5" fill="none" stroke="url(#c-grey)" stroke-width="2"/>' +
        '<path d="M30 46 h13 l7 6 l7 -6 h13" fill="none" stroke="' + O + '" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<path d="M30 46 h13 l7 6 l7 -6 h13" fill="none" stroke="#ffd83a" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        txt('ATTITUDE', 91, 11));
    },
    // [ART PLACEHOLDER] Big-faced altimeter reading ~2,800 ft.
    ALT: function () {
      var t = '';
      for (var i = 0; i < 10; i++) { var a = i * 36 * Math.PI / 180; t += '<line x1="' + (50 + 21 * Math.sin(a)).toFixed(1) + '" y1="' + (45 - 21 * Math.cos(a)).toFixed(1) + '" x2="' + (50 + 25 * Math.sin(a)).toFixed(1) + '" y2="' + (45 - 25 * Math.cos(a)).toFixed(1) + '" stroke="' + O + '" stroke-width="3" stroke-linecap="round"/>'; }
      var hand = function (deg, len, w, col) { var a = deg * Math.PI / 180; return '<line x1="50" y1="45" x2="' + (50 + len * Math.sin(a)).toFixed(1) + '" y2="' + (45 - len * Math.cos(a)).toFixed(1) + '" stroke="' + O + '" stroke-width="' + (w + 3) + '" stroke-linecap="round"/><line x1="50" y1="45" x2="' + (50 + len * Math.sin(a)).toFixed(1) + '" y2="' + (45 - len * Math.cos(a)).toFixed(1) + '" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>'; };
      return svg(tile('c-blue') +
        '<circle cx="50" cy="45" r="30" fill="url(#c-white)" stroke="' + O + '" stroke-width="4"/>' + t +
        hand(288, 20, 3.5, '#3a4a8f') + hand(101, 12, 4.5, '#ff5d5d') +
        '<circle cx="50" cy="45" r="4" fill="url(#c-gold)" stroke="' + O + '" stroke-width="2"/>' +
        txt('ALT', 91, 13));
    },
    // [ART PLACEHOLDER] Chubby commuter ferry on cartoon waves (unbranded).
    FER: function () {
      return svg(tile('c-orange') +
        '<path d="M14 58 L86 58 L78 72 L22 72Z" fill="url(#c-white)"' + S + '/>' +
        '<path d="M18 64 L82 64" stroke="#ff5d5d" stroke-width="3.5"/>' +
        '<rect x="26" y="42" width="46" height="16" rx="5" fill="url(#c-white)"' + S + '/>' +
        '<rect x="36" y="30" width="26" height="12" rx="4" fill="url(#c-white)"' + S + '/>' +
        '<g fill="#5bb8ff" stroke="' + O + '" stroke-width="1.6">' + [32, 41, 50, 59, 66].map(function (x) { return '<circle cx="' + x + '" cy="50" r="3"/>'; }).join('') + '<rect x="41" y="33" width="16" height="5" rx="2"/></g>' +
        waves(72, 'url(#c-water)') +
        txt('FERRY', 24, 13, '#fff'));
    },
    // [ART PLACEHOLDER] Puffy yellow life vest with whistle and straps.
    VST: function () {
      return svg(tile('c-orange') +
        '<path d="M28 18 Q38 22 44 30 L44 78 Q36 86 26 80 Q18 74 20 56 Q22 34 28 18Z" fill="url(#c-yellow)"' + S + '/>' +
        '<path d="M72 18 Q62 22 56 30 L56 78 Q64 86 74 80 Q82 74 80 56 Q78 34 72 18Z" fill="url(#c-yellow)"' + S + '/>' +
        '<path d="M28 18 Q50 28 72 18" fill="none"' + S + '/>' +
        '<rect x="22" y="58" width="56" height="6" rx="3" fill="url(#c-grey)"' + S + '/>' +
        '<circle cx="66" cy="38" r="4" fill="#ff5d5d"' + S + '/>' +
        '<path d="M26 32 Q28 26 32 24" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>' +
        txt('LIFE VEST', 94, 11));
    },
    // [ART PLACEHOLDER] Cartoon control tower with a blinking beacon.
    TWR: function () {
      return svg(tile('c-orange') +
        '<path d="M14 28 q4 -6 10 -3 q4 -6 10 0 q5 1 3 6 h-22z" fill="#fff" opacity=".85"/>' +
        '<rect x="42" y="42" width="16" height="40" rx="3" fill="url(#c-white)"' + S + '/>' +
        '<path d="M30 30 L70 30 L64 46 L36 46Z" fill="url(#c-teal)"' + S + '/>' +
        '<path d="M38 34 L62 34" stroke="#fff" stroke-width="2.5" opacity=".8"/>' +
        '<rect x="34" y="22" width="32" height="8" rx="3" fill="url(#c-red)"' + S + '/>' +
        '<line x1="50" y1="10" x2="50" y2="22" stroke="' + O + '" stroke-width="3"/>' +
        '<circle cx="50" cy="10" r="4.5" fill="#ff4545"' + S + '/>' +
        '<rect x="16" y="80" width="68" height="6" rx="3" fill="url(#c-grey)"' + S + '/>' +
        txt('TOWER', 96, 11));
    },
    // [ART PLACEHOLDER] Captain's cap: navy crown, gold braid, shiny visor.
    CAP: function () {
      return svg(tile('c-orange') +
        '<path d="M14 40 Q50 12 86 40 Q84 50 76 56 L24 56 Q16 50 14 40Z" fill="url(#c-white)"' + S + '/>' +
        '<path d="M22 54 L78 54 L76 66 L24 66Z" fill="url(#c-navy)"' + S + '/>' +
        '<path d="M24 60 L76 60" stroke="url(#c-gold)" stroke-width="4"/>' +
        '<path d="M20 66 Q50 82 80 66 Q72 76 50 78 Q28 76 20 66Z" fill="#141a33"' + S + '/>' +
        '<path d="M30 70 Q50 76 66 70" stroke="#fff" stroke-width="2" fill="none" opacity=".6" stroke-linecap="round"/>' +
        '<path d="M50 38 C42 33 34 33 28 35 C34 38 40 41 48 43Z M50 38 C58 33 66 33 72 35 C66 38 60 41 52 43Z" fill="url(#c-gold)" stroke="' + O + '" stroke-width="1.8"/>' +
        '<circle cx="50" cy="41" r="6" fill="url(#c-gold)"' + S + '/>' +
        txt('CAPTAIN', 93, 11));
    },
    // [ART PLACEHOLDER] "MY AIRCRAFT" yoke with sparkles. ("My aircraft." 15:27:23)
    WILD: function () {
      return svg(tile('c-purple') +
        '<circle cx="50" cy="38" r="26" fill="url(#c-glow)" opacity=".6"/>' +
        '<path d="M20 26 Q20 14 32 14 L38 14 L41 24 L59 24 L62 14 L68 14 Q80 14 80 26 L80 40 Q80 50 70 50 L60 50 L56 44 L44 44 L40 50 L30 50 Q20 50 20 40Z" fill="url(#c-grey)"' + S + '/>' +
        '<rect x="44" y="44" width="12" height="14" fill="url(#c-grey)"' + S + '/>' +
        '<rect x="24" y="26" width="52" height="14" rx="5" fill="url(#c-gold)"' + S + '/>' +
        '<text x="50" y="36.2" text-anchor="middle" font-size="7.6" font-weight="900" fill="' + O + '">MY AIRCRAFT</text>' +
        txt('WILD', 84, 26, 'url(#c-gold)') +
        spark(18, 60, 6) + spark(84, 58, 5) + spark(80, 12, 4));
    },
    // [ART PLACEHOLDER] Cartoon Canada goose in flight, feathers flying.
    GOOSE: function () {
      return svg(tile('c-sky') +
        '<path d="M14 26 q4 -6 10 -3 q4 -6 10 0 q5 1 3 6 h-22z" fill="#fff"/>' +
        '<g transform="translate(48 52) scale(.95)">' + gooseShape() + '</g>' +
        '<path d="M78 70 q4 -6 8 -2 q-3 5 -8 2z M16 74 q4 -5 8 -1 q-3 4 -8 1z" fill="#fff" stroke="' + O + '" stroke-width="1.4"/>' +
        txt('GOOSE', 92, 12), 'sym-goose');
    },
    // [ART PLACEHOLDER] Descending cartoon airliner + value. Main "dollar" symbol.
    PLANE: function (cell, fmt) {
      var isJp = cell && cell.jp;
      var t = isJp ? root.HH_CONFIG.jackpots[cell.jp].name : (cell && cell.value != null ? fmt(cell.value) : '');
      var size = isJp ? (t.length > 10 ? 9 : 12) : (t.length > 7 ? 15 : 19);
      return svg(tile(isJp ? 'c-pink' : 'c-navy') +
        '<path d="M10 20 L26 28 M8 30 L22 36 M14 12 L28 20" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>' +
        '<g transform="translate(54 38) rotate(16) scale(.78)">' + airliner(isJp ? '#ffd23a' : '#ff5d5d') + '</g>' +
        txt(t, 84, size, isJp ? '#fff' : 'url(#c-gold)'), 'sym-plane');
    },
    // [ART PLACEHOLDER] Gold "Miracle" medal on a ribbon: 155.
    MEDAL: function () {
      return svg(tile('c-pink') +
        '<path d="M34 8 L46 34 L38 36 Z" fill="#3b7bff"' + S + '/><path d="M66 8 L54 34 L62 36Z" fill="#ff4d6d"' + S + '/>' +
        '<circle cx="50" cy="52" r="26" fill="url(#c-gold)"' + S + '/>' +
        '<circle cx="50" cy="52" r="19" fill="none" stroke="#c07a00" stroke-width="2.4"/>' +
        txt('155', 59, 17, '#fff') +
        '<path d="M40 40 Q44 34 50 33" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>' +
        spark(80, 26, 5) + spark(20, 72, 4) +
        txt('FREE SPINS', 92, 11), 'sym-medal');
    },
    // [ART PLACEHOLDER] Friendly cartoon Captain bust. COLLECT, reel 5 only.
    SULLY: function () {
      return svg(tile('c-red') +
        '<circle cx="50" cy="40" r="30" fill="url(#c-glow)" opacity=".5"/>' +
        '<g transform="translate(50 40) scale(.82)">' + bust() + '</g>' +
        '<path d="M10 70 L90 70 L86 80 L90 90 L10 90 L14 80Z" fill="url(#c-gold)"' + S + '/>' +
        txt('COLLECT', 85, 12.5, '#fff'), 'sym-sully');
    },
    // [ART PLACEHOLDER] Cartoon Hudson: skyline, waves, rescue boat. Glide modifier.
    HUDSON: function (cell, fmt) {
      var eff = cell && cell.effect ? { DOUBLE: 'x2', UPGRADE: 'UPGRADE', ADD: 'ADD' }[cell.effect] : 'HUDSON';
      var val = cell && cell.value ? fmt(cell.value) : '';
      return svg(tile('c-teal') +
        skyline('#6f7fd6', 50) + waves(50, 'url(#c-water)') +
        '<path d="M58 58 L80 58 L76 64 L62 64Z" fill="url(#c-white)"' + S + '/><rect x="64" y="52" width="9" height="6" rx="2" fill="url(#c-white)"' + S + '/>' +
        '<rect x="' + (50 - eff.length * 4 - 6) + '" y="9" width="' + (eff.length * 8 + 12) + '" height="15" rx="7.5" fill="' + O + '"/>' +
        '<text x="50" y="20.5" text-anchor="middle" font-size="11" font-weight="900" fill="#ffe27a">' + eff + '</text>' +
        (val ? txt(val, 86, val.length > 7 ? 14 : 17, '#fff') : txt('RIVER', 86, 13, '#fff')), 'sym-hudson');
    },
    // [ART PLACEHOLDER] Golden river at sunset, sparkles. WIN ALL.
    GOLD: function () {
      return svg(tile('c-gold') +
        skyline('#c0711a', 48) + waves(48, '#ffb52e') +
        spark(18, 20, 6) + spark(82, 22, 7) + spark(66, 14, 4) +
        txt('WIN ALL', 78, 17, '#fff') +
        txt('GOLDEN', 22, 10, '#fff'), 'sym-gold');
    },
    // [ART PLACEHOLDER] Big glowing APU power button.
    APU: function () {
      return svg(tile('c-green') +
        '<circle cx="50" cy="42" r="24" fill="url(#c-white)"' + S + '/>' +
        '<path d="M42 32 A13 13 0 1 0 58 32" stroke="' + O + '" stroke-width="8" fill="none" stroke-linecap="round"/>' +
        '<path d="M42 32 A13 13 0 1 0 58 32" stroke="#22c25a" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M50 26 L50 42" stroke="' + O + '" stroke-width="8" stroke-linecap="round"/><path d="M50 26 L50 42" stroke="#22c25a" stroke-width="4.5" stroke-linecap="round"/>' +
        txt('APU', 82, 15) + txt('RESPINS!', 95, 9), 'sym-apu');
    }
  };

  /* Full-body walk-on figure (viewBox 0 0 200 480), cartoon proportions.
   * [ART PLACEHOLDER] Friendly cartoon Capt. Sullenberger in the 2009
   * captain's uniform; measured, upright walk. Not a caricature.
   * Group classes (.leg-*, .arm-*, .sully-head) are animated by CSS. */
  function sullyFigure() {
    var s = ' stroke="' + O + '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
    return '<svg class="sully-svg" viewBox="0 0 200 480" aria-hidden="true">' +
      '<ellipse cx="100" cy="470" rx="58" ry="9" fill="#000" opacity=".3"/>' +
      '<g class="leg leg-back"><path d="M90 272 L84 436 L106 436 L108 272Z" fill="#26346f"' + s + '/><path d="M78 434 L110 434 Q116 452 104 454 L76 454 Q70 444 78 434Z" fill="#141a33"' + s + '/></g>' +
      '<g class="arm arm-back"><path d="M70 132 Q58 190 64 248 L80 248 Q78 190 86 138Z" fill="#26346f"' + s + '/><rect x="62" y="232" width="20" height="7" fill="url(#c-gold)" stroke="' + O + '" stroke-width="2"/><circle cx="72" cy="258" r="11" fill="url(#c-skin)"' + s + '/></g>' +
      '<path d="M64 124 Q100 106 136 124 L142 282 L58 282Z" fill="url(#c-navy)"' + s + '/>' +
      '<path d="M86 116 L100 168 L114 116Z" fill="#fff"' + s + '/><path d="M96 122 L100 176 L104 122Z" fill="#2b3566"/>' +
      '<path d="M86 116 L78 200 L100 168Z M114 116 L122 200 L100 168Z" fill="#2c3d86"' + s + '/>' +
      '<path d="M110 146 C116 142 124 142 130 144 C124 147 118 149 112 150Z" fill="url(#c-gold)" stroke="' + O + '" stroke-width="2"/>' +
      '<g fill="url(#c-gold)" stroke="' + O + '" stroke-width="2"><circle cx="100" cy="200" r="4"/><circle cx="100" cy="228" r="4"/><circle cx="100" cy="256" r="4"/></g>' +
      '<g class="leg leg-front"><path d="M100 272 L104 436 L126 436 L118 272Z" fill="#2c3d86"' + s + '/><path d="M98 434 L130 434 Q136 452 124 454 L96 454 Q90 444 98 434Z" fill="#141a33"' + s + '/></g>' +
      '<g class="sully-head"><g transform="translate(100 64) scale(1.55)">' +
      '<rect x="-7" y="14" width="14" height="13" fill="url(#c-skin)" stroke="' + O + '" stroke-width="3"/>' +
      '<ellipse cx="-19" cy="2" rx="4" ry="6" fill="url(#c-skin)" stroke="' + O + '" stroke-width="3"/><ellipse cx="19" cy="2" rx="4" ry="6" fill="url(#c-skin)" stroke="' + O + '" stroke-width="3"/>' +
      '<ellipse cx="0" cy="0" rx="19" ry="21" fill="url(#c-skin)" stroke="' + O + '" stroke-width="3"/>' +
      '<path d="M-19 -2 Q-22 -24 0 -24 Q22 -24 19 -2 Q16 -14 4 -15 Q-6 -10 -14 -14 Q-17 -10 -19 -2Z" fill="url(#c-white)" stroke="' + O + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-9 -5 Q-6 -7 -3 -5 M3 -5 Q6 -7 9 -5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<g fill="' + O + '"><ellipse cx="-6" cy="0" rx="2.2" ry="2.6"/><ellipse cx="6" cy="0" rx="2.2" ry="2.6"/></g>' +
      '<g fill="#fff"><circle cx="-5.2" cy="-1" r=".8"/><circle cx="6.8" cy="-1" r=".8"/></g>' +
      '<path d="M0 2 Q-2 7 1 8" stroke="#c98a6a" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M-10 12 Q-5 8 0 10 Q5 8 10 12 Q6 15 0 13 Q-6 15 -10 12Z" fill="#fff" stroke="' + O + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M-4 16 Q0 18 4 16" stroke="#a5624a" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '</g></g>' +
      '<g class="arm arm-front"><path d="M130 132 Q144 190 136 248 L120 248 Q124 190 114 138Z" fill="#2c3d86"' + s + '/><rect x="118" y="232" width="20" height="7" fill="url(#c-gold)" stroke="' + O + '" stroke-width="2"/><circle cx="128" cy="258" r="11" fill="url(#c-skin)"' + s + '/></g>' +
      '</svg>';
  }

  /* Canvas airliner for the cinematics, cartoon style: thick outline, red
   * tail, round windows. Nose right. [ART PLACEHOLDER] */
  function drawAirliner(ctx, x, y, scale, angle, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = O; ctx.lineWidth = 1.6;
    function shape(pts, fill) { ctx.beginPath(); pts(); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
    shape(function () { ctx.moveTo(-6, 1); ctx.lineTo(-18, 13); ctx.lineTo(-11, 13); ctx.lineTo(8, 2); }, '#a9b6c8');
    var g = ctx.createLinearGradient(0, -6, 0, 6); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfdbea');
    shape(function () { ctx.moveTo(-40, 1); ctx.quadraticCurveTo(-42, -6, -34, -6); ctx.lineTo(24, -6); ctx.quadraticCurveTo(40, -6, 43, 0); ctx.quadraticCurveTo(40, 6, 24, 6); ctx.lineTo(-34, 6); ctx.quadraticCurveTo(-42, 6, -40, 1); }, g);
    shape(function () { ctx.moveTo(-34, -5); ctx.lineTo(-42, -20); ctx.lineTo(-33, -20); ctx.lineTo(-22, -5); }, '#ff5d5d');
    ctx.fillStyle = '#2d3a6b'; ctx.beginPath(); ctx.moveTo(32, -4.5); ctx.quadraticCurveTo(38, -4, 40.5, -1); ctx.lineTo(33, -1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5bb8ff'; ctx.lineWidth = 0.8;
    for (var wx = -26; wx <= 22; wx += 6) { ctx.beginPath(); ctx.arc(wx, -1.5, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.lineWidth = 1.6;
    shape(function () { ctx.moveTo(-4, 2); ctx.lineTo(-16, 16); ctx.lineTo(-8, 16); ctx.lineTo(10, 3); }, '#c3cede');
    if (opts.engines) {
      var eg = ctx.createRadialGradient(-16, 8.5, 0, -16, 8.5, 12);
      eg.addColorStop(0, 'rgba(255,230,150,.95)'); eg.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(-18, 8.5, 12, 0, Math.PI * 2); ctx.fill();
    }
    shape(function () { ctx.moveTo(-12, 5); ctx.lineTo(0, 5); ctx.quadraticCurveTo(3, 8.5, 0, 12); ctx.lineTo(-12, 12); ctx.quadraticCurveTo(-14, 8.5, -12, 5); }, '#aab7ca');
    ctx.restore();
  }

  function goose(size) {
    return '<svg viewBox="-50 -45 100 90" width="' + size + '" height="' + size + '" class="flock-goose">' + gooseShape().replace('<path d="M-14 2 Q-34 -30', '<path class="wing" d="M-14 2 Q-34 -30') + '</svg>';
  }

  var ART = {
    DEFS: DEFS,
    symbol: function (sym, cell, fmt) { return (SYMBOL_ART[sym] || SYMBOL_ART.QRH)(cell, fmt || String); },
    sullyFigure: sullyFigure,
    portrait: function () { return '<svg viewBox="0 0 100 100" class="portrait-svg sym-svg cartoon"><g transform="translate(50 42) scale(1.05)">' + bust() + '</g></svg>'; },
    drawAirliner: drawAirliner,
    goose: goose,
    skylineSvg: function () {
      // Background skyline across the stage (generic, unbranded), cartoon outlined.
      var s = '<svg viewBox="0 0 1000 200" preserveAspectRatio="none" class="bg-skyline-svg">', x = 0, i = 0;
      var cols = ['#3d4f8f', '#4a5ea3', '#36477f'];
      while (x < 1000) {
        var w = 18 + ((i * 37) % 30), h = 30 + ((i * 53) % 110) + (x > 380 && x < 520 ? 40 : 0);
        s += '<rect x="' + x + '" y="' + (200 - h) + '" width="' + w + '" height="' + h + '" rx="3" fill="' + cols[i % 3] + '" stroke="' + O + '" stroke-width="3"/>';
        if (i % 2) for (var wy = 200 - h + 8; wy < 192; wy += 12) s += '<rect x="' + (x + 5) + '" y="' + wy + '" width="' + (w - 10) + '" height="4" rx="2" fill="#ffe27a" opacity="' + (0.35 + ((i + wy) % 5) / 10) + '"/>';
        x += w + 3; i++;
      }
      return s + '</svg>';
    }
  };

  root.HH_ART = ART;
})(window);
