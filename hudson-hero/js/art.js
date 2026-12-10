/* =============================================================================
 * HUDSON HERO — art.js
 * -----------------------------------------------------------------------------
 * PLACEHOLDER ART. Every symbol, the Sully figure and the airliner below are
 * vector stand-ins, drawn so the game is fully playable today. Each one is
 * marked [ART PLACEHOLDER] and maps to a final asset in README.md
 * ("Art pipeline"). Swap a placeholder by making its function return an
 * <img> tag (or <video>/<canvas>) for the rendered asset at the same size:
 *
 *   ART.symbol('CAP')  ->  '<img src="assets/symbols/cap.webp" alt="">'
 *
 * Final direction: photoreal-but-heightened 3D, cinematic lighting, soft
 * particles (spray, feathers, mist), built from real photo and video
 * reference of Captain Sullenberger, the A320, the Hudson and the rescue.
 * ========================================================================== */
(function (root) {
  'use strict';

  // Shared gradients and filters, injected once into the page.
  var DEFS = '' +
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<linearGradient id="hh-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b6a8f"/><stop offset="1" stop-color="#16233a"/></linearGradient>' +
    '<linearGradient id="hh-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#f2c75c"/><stop offset=".7" stop-color="#b9821f"/><stop offset="1" stop-color="#6e4a0c"/></linearGradient>' +
    '<linearGradient id="hh-goldflat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset="1" stop-color="#c8901f"/></linearGradient>' +
    '<linearGradient id="hh-navy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26324f"/><stop offset="1" stop-color="#0b1222"/></linearGradient>' +
    '<linearGradient id="hh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc7ef"/><stop offset="1" stop-color="#e9f1f8"/></linearGradient>' +
    '<linearGradient id="hh-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f6f8f"/><stop offset="1" stop-color="#0f2a3d"/></linearGradient>' +
    '<linearGradient id="hh-goldwater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#9a6510"/></linearGradient>' +
    '<linearGradient id="hh-fuselage" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#d9dee6"/><stop offset="1" stop-color="#8d97a6"/></linearGradient>' +
    '<radialGradient id="hh-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d0" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="hh-skin" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#f3d2b8"/><stop offset="1" stop-color="#c99a7c"/></radialGradient>' +
    '<radialGradient id="hh-tile-low" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#22385a"/><stop offset="1" stop-color="#0a1426"/></radialGradient>' +
    '<radialGradient id="hh-tile-high" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#3a2a12"/><stop offset="1" stop-color="#120c05"/></radialGradient>' +
    '<filter id="hh-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#000" flood-opacity=".55"/></filter>' +
    '</defs></svg>';

  function svg(body, extraClass) {
    return '<svg class="sym-svg ' + (extraClass || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + body + '</svg>';
  }
  function tile(kind) {
    var stroke = kind === 'high' ? 'url(#hh-gold)' : 'url(#hh-steel)';
    var fill = kind === 'high' ? 'url(#hh-tile-high)' : 'url(#hh-tile-low)';
    return '<rect x="5" y="5" width="90" height="90" rx="14" fill="' + fill + '" stroke="' + stroke + '" stroke-width="3"/>';
  }
  function label(text, y, size, fill) {
    return '<text x="50" y="' + y + '" text-anchor="middle" font-size="' + (size || 11) + '" font-weight="800" letter-spacing=".5" fill="' + (fill || '#e8eef7') + '" filter="url(#hh-shadow)">' + text + '</text>';
  }

  // A320-style side silhouette, nose to the right, centred on (0,0), ~80 wide.
  var AIRLINER = '' +
    '<path d="M-40 2 Q-42 -3 -36 -4 L28 -4 Q38 -4 42 0 Q38 4 28 4 L-34 4 Q-40 4 -40 2Z" fill="url(#hh-fuselage)" stroke="#5c6675" stroke-width=".8"/>' +
    '<path d="M-36 -4 L-42 -20 L-34 -20 L-24 -4Z" fill="#c9d1dc" stroke="#5c6675" stroke-width=".8"/>' +
    '<path d="M-6 1 L-18 14 L-11 14 L8 2Z" fill="#b8c2cf" stroke="#5c6675" stroke-width=".8"/>' +
    '<rect x="-12" y="4" width="11" height="5" rx="2.5" fill="#8a94a3" stroke="#4d5664" stroke-width=".6"/>' +
    '<path d="M33 -3 L38 -1.6 L33 -1Z" fill="#20304a"/>' +
    '<g fill="#3b4a63">' + [-28, -22, -16, -10, -4, 2, 8, 14, 20].map(function (x) { return '<rect x="' + x + '" y="-2" width="2.6" height="2" rx=".6"/>'; }).join('') + '</g>';

  var SYMBOL_ART = {
    // [ART PLACEHOLDER] Brushed-metal quick-reference handbook, red tab "ENG DUAL FAILURE".
    QRH: function () {
      return svg(tile('low') +
        '<rect x="28" y="20" width="44" height="58" rx="4" fill="#e9e3d2" stroke="#8b7b55" stroke-width="2"/>' +
        '<rect x="40" y="15" width="20" height="9" rx="3" fill="#7d8796"/>' +
        '<g stroke="#2d6b3e" stroke-width="3" fill="none" stroke-linecap="round"><path d="M33 34 l4 4 l6 -7"/><path d="M33 48 l4 4 l6 -7"/><path d="M33 62 l4 4 l6 -7"/></g>' +
        '<g stroke="#6c6655" stroke-width="2.4"><line x1="47" y1="36" x2="66" y2="36"/><line x1="47" y1="50" x2="66" y2="50"/><line x1="47" y1="64" x2="62" y2="64"/></g>' +
        label('QRH', 92, 10));
    },
    // [ART PLACEHOLDER] Gold airline pilot wings, embossed, specular highlight.
    WNG: function () {
      var wing = function (d) { return '<path d="' + d + '" fill="url(#hh-gold)" stroke="#6e4a0c" stroke-width="1"/>'; };
      return svg(tile('low') +
        wing('M50 46 C38 40 22 38 10 40 C22 44 30 48 44 52Z') +
        wing('M50 46 C62 40 78 38 90 40 C78 44 70 48 56 52Z') +
        wing('M46 50 C36 50 24 52 16 56 C28 56 36 56 46 56Z') +
        wing('M54 50 C64 50 76 52 84 56 C72 56 64 56 54 56Z') +
        '<circle cx="50" cy="50" r="10" fill="url(#hh-gold)" stroke="#6e4a0c" stroke-width="1.5"/>' +
        '<path d="M50 43 l2 5 h5 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 h5z" fill="#fff4cf"/>' +
        label('WINGS', 82, 10));
    },
    // [ART PLACEHOLDER] Glass-cockpit attitude indicator, horizon slightly banked.
    ATT: function () {
      return svg(tile('low') +
        '<clipPath id="hh-attclip"><circle cx="50" cy="46" r="28"/></clipPath>' +
        '<g clip-path="url(#hh-attclip)" transform="rotate(-12 50 46)"><rect x="10" y="0" width="80" height="46" fill="#3d8be0"/><rect x="10" y="46" width="80" height="50" fill="#8a5a2b"/><line x1="10" y1="46" x2="90" y2="46" stroke="#fff" stroke-width="2"/>' +
        '<g stroke="#fff" stroke-width="1.4"><line x1="42" y1="38" x2="58" y2="38"/><line x1="45" y1="30" x2="55" y2="30"/><line x1="42" y1="54" x2="58" y2="54"/></g></g>' +
        '<circle cx="50" cy="46" r="28" fill="none" stroke="#c8d3e2" stroke-width="3"/>' +
        '<path d="M32 47 h12 l6 5 l6 -5 h12" fill="none" stroke="#ffd23f" stroke-width="3.2" stroke-linejoin="round"/>' +
        label('ATTITUDE', 90, 9));
    },
    // [ART PLACEHOLDER] Altimeter dial reading ~2,800 ft (bird-strike altitude).
    ALT: function () {
      var ticks = '';
      for (var i = 0; i < 10; i++) { var a = i * 36 * Math.PI / 180; ticks += '<line x1="' + (50 + 22 * Math.sin(a)) + '" y1="' + (46 - 22 * Math.cos(a)) + '" x2="' + (50 + 27 * Math.sin(a)) + '" y2="' + (46 - 27 * Math.cos(a)) + '" stroke="#e8eef7" stroke-width="2"/>'; }
      return svg(tile('low') +
        '<circle cx="50" cy="46" r="30" fill="#0d1117" stroke="#c8d3e2" stroke-width="3"/>' + ticks +
        '<line x1="50" y1="46" x2="' + (50 + 20 * Math.sin(288 * Math.PI / 180)) + '" y2="' + (46 - 20 * Math.cos(288 * Math.PI / 180)) + '" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="50" y1="46" x2="' + (50 + 12 * Math.sin(101 * Math.PI / 180)) + '" y2="' + (46 - 12 * Math.cos(101 * Math.PI / 180)) + '" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/>' +
        '<circle cx="50" cy="46" r="3" fill="#c8d3e2"/>' +
        '<text x="50" y="62" text-anchor="middle" font-size="7" fill="#9fb3c8" font-weight="700">2800 FT</text>' +
        label('ALT', 92, 10));
    },
    // [ART PLACEHOLDER] Commuter ferry (unbranded), bow wake, Jersey shoreline behind.
    FER: function () {
      return svg(tile('high') +
        '<rect x="10" y="58" width="80" height="28" fill="url(#hh-water)"/>' +
        '<path d="M16 58 L84 58 L78 68 L22 68Z" fill="#f4f6f8" stroke="#3a4250" stroke-width="1.2"/>' +
        '<rect x="28" y="44" width="40" height="14" rx="2" fill="#f4f6f8" stroke="#3a4250" stroke-width="1.2"/>' +
        '<rect x="36" y="34" width="22" height="10" rx="2" fill="#e8ecef" stroke="#3a4250" stroke-width="1.2"/>' +
        '<g fill="#2f5d8a">' + [31, 38, 45, 52, 59].map(function (x) { return '<rect x="' + x + '" y="48" width="5" height="5" rx="1"/>'; }).join('') + '</g>' +
        '<path d="M20 64 L84 64" stroke="#c23b3b" stroke-width="2.2"/>' +
        '<path d="M12 72 q8 -4 16 0 t16 0 t16 0 t16 0 t16 0" stroke="#cfe6f5" stroke-width="1.6" fill="none" opacity=".8"/>' +
        label('FERRY', 24, 11, '#ffe6a6'));
    },
    // [ART PLACEHOLDER] Inflated yellow life vest, reflective tape, cabin lighting.
    VST: function () {
      return svg(tile('high') +
        '<path d="M30 22 Q50 34 70 22 L76 70 Q64 84 54 78 L54 46 L46 46 L46 78 Q36 84 24 70Z" fill="#ffcc1f" stroke="#a77a00" stroke-width="2"/>' +
        '<path d="M42 22 Q50 30 58 22" fill="none" stroke="#a77a00" stroke-width="2"/>' +
        '<rect x="28" y="58" width="18" height="4" fill="#dfe6ee"/><rect x="54" y="58" width="18" height="4" fill="#dfe6ee"/>' +
        '<circle cx="62" cy="36" r="3" fill="#c23b3b"/>' +
        label('LIFE VEST', 93, 9.5, '#ffe6a6'));
    },
    // [ART PLACEHOLDER] LaGuardia control tower at golden hour (generic, no logos).
    TWR: function () {
      return svg(tile('high') +
        '<rect x="44" y="40" width="12" height="44" fill="#d8dde4" stroke="#5c6675" stroke-width="1.2"/>' +
        '<path d="M34 30 L66 30 L62 42 L38 42Z" fill="#2c4f6e" stroke="#d8dde4" stroke-width="1.5"/>' +
        '<rect x="38" y="24" width="24" height="6" fill="#d8dde4"/><line x1="50" y1="12" x2="50" y2="24" stroke="#d8dde4" stroke-width="2"/>' +
        '<circle cx="50" cy="11" r="2.5" fill="#ff5148"/>' +
        '<g fill="#9ed1ff" opacity=".8"><rect x="39" y="32" width="5" height="7"/><rect x="47" y="32" width="6" height="7"/><rect x="56" y="32" width="5" height="7"/></g>' +
        '<rect x="12" y="84" width="76" height="4" fill="#3a4250"/>' +
        label('LGA', 96, 8, '#ffe6a6'));
    },
    // [ART PLACEHOLDER] Captain's cap, gold braid and wings badge, studio lit.
    CAP: function () {
      return svg(tile('high') +
        '<ellipse cx="50" cy="66" rx="36" ry="9" fill="#0b1222"/>' +
        '<path d="M18 62 Q50 72 82 62 Q86 40 50 30 Q14 40 18 62Z" fill="url(#hh-navy)" stroke="#000" stroke-width="1"/>' +
        '<path d="M14 40 Q50 16 86 40 Q76 30 50 28 Q24 30 14 40Z" fill="#f1f3f6" stroke="#9aa3af" stroke-width="1"/>' +
        '<path d="M22 60 Q50 68 78 60" fill="none" stroke="url(#hh-gold)" stroke-width="3.5"/>' +
        '<path d="M50 40 C44 37 38 37 33 38 C38 40 42 42 48 44Z M50 40 C56 37 62 37 67 38 C62 40 58 42 52 44Z" fill="url(#hh-gold)"/>' +
        '<circle cx="50" cy="43" r="4" fill="url(#hh-gold)"/>' +
        '<path d="M28 70 Q50 82 72 70 L68 76 Q50 86 32 76Z" fill="#05080f"/>' +
        label('CAPTAIN', 94, 9.5, '#ffe6a6'));
    },
    // [ART PLACEHOLDER] Captain's side-stick / yoke, "MY AIRCRAFT" engraved plate.
    // ("My aircraft." — the captain taking control, 15:27:23.)
    WILD: function () {
      return svg('<rect x="4" y="4" width="92" height="92" rx="14" fill="url(#hh-navy)" stroke="url(#hh-gold)" stroke-width="4"/>' +
        '<circle cx="50" cy="40" r="26" fill="url(#hh-glow)"/>' +
        '<path d="M22 30 Q22 18 34 18 L40 18 L42 28 L58 28 L60 18 L66 18 Q78 18 78 30 L78 44 Q78 52 70 52 L60 52 L56 46 L44 46 L40 52 L30 52 Q22 52 22 44Z" fill="#2b3446" stroke="#c8d3e2" stroke-width="2"/>' +
        '<rect x="45" y="46" width="10" height="18" fill="#59657a"/>' +
        '<rect x="40" y="31" width="20" height="10" rx="2" fill="url(#hh-gold)"/>' +
        '<text x="50" y="39" text-anchor="middle" font-size="5.6" font-weight="900" fill="#3a2706">MY AIRCRAFT</text>' +
        label('WILD', 86, 19, '#ffe08a'), 'sym-wild');
    },
    // [ART PLACEHOLDER] Photoreal Canada goose in flight, motion blur, feathers.
    GOOSE: function () {
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="url(#hh-sky)" stroke="#6c7a8a" stroke-width="3"/>' +
        '<g transform="translate(50 52) rotate(-8)">' +
        '<path d="M-26 0 Q-6 -8 14 -2 Q20 2 14 6 Q-6 10 -26 4Z" fill="#7b6a58" stroke="#3b3128" stroke-width="1"/>' +
        '<path d="M-14 0 Q-30 -30 -8 -32 Q2 -14 6 -2Z" fill="#5e4f40" stroke="#3b3128" stroke-width="1"/>' +
        '<path d="M-10 6 Q-24 30 -2 28 Q4 16 6 6Z" fill="#6b5b49" stroke="#3b3128" stroke-width="1"/>' +
        '<path d="M14 -2 Q26 -10 30 -18" stroke="#141414" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="-20" rx="6" ry="4" fill="#141414"/>' +
        '<path d="M28 -20 Q31 -16 34 -19" stroke="#f4f4f4" stroke-width="2.2" fill="none"/>' +
        '<path d="M37 -21 L42 -20 L37 -18Z" fill="#141414"/>' +
        '<path d="M-26 1 L-34 -2 L-33 5Z" fill="#141414"/>' +
        '</g>' + label('GOOSE', 92, 10, '#1b2635'), 'sym-goose');
    },
    // [ART PLACEHOLDER] Rendered A320-style airliner, nose down in a powerless
    // glide, engines dark. Value plate below. (Primary "dollar amount" carrier.)
    PLANE: function (cell, fmt) {
      var txt = cell && cell.jp ? (root.HH_CONFIG.jackpots[cell.jp].name) : (cell && cell.value != null ? fmt(cell.value) : '');
      var size = cell && cell.jp ? (txt.length > 10 ? 7.5 : 9.5) : (txt.length > 7 ? 13 : 16);
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="url(#hh-tile-low)" stroke="' + (cell && cell.jp ? '#ff9e3d' : 'url(#hh-gold)') + '" stroke-width="3"/>' +
        '<g transform="translate(52 34) rotate(16) scale(.9)">' + AIRLINER + '</g>' +
        '<path d="M14 18 L30 26" stroke="#9fc6e8" stroke-width="1" opacity=".5"/>' +
        '<text x="50" y="80" text-anchor="middle" font-size="' + size + '" font-weight="900" fill="' + (cell && cell.jp ? '#ffb45e' : '#ffe08a') + '" filter="url(#hh-shadow)" class="plane-value">' + txt + '</text>', 'sym-plane');
    },
    // [ART PLACEHOLDER] Struck-gold medallion: "MIRACLE ON THE HUDSON · 155".
    MEDAL: function () {
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="#1a0f2e" stroke="url(#hh-gold)" stroke-width="3"/>' +
        '<circle cx="50" cy="46" r="32" fill="url(#hh-gold)" stroke="#6e4a0c" stroke-width="2"/>' +
        '<circle cx="50" cy="46" r="25" fill="none" stroke="#fff3c4" stroke-width="1.2" opacity=".7"/>' +
        '<text x="50" y="42" text-anchor="middle" font-size="8" font-weight="900" fill="#4a2f05">MIRACLE</text>' +
        '<text x="50" y="58" text-anchor="middle" font-size="16" font-weight="900" fill="#4a2f05">155</text>' +
        label('FREE SPINS', 90, 8.5, '#ffe08a'), 'sym-medal');
    },
    // [ART PLACEHOLDER] Photoreal portrait of Captain Sullenberger (2009 uniform,
    // calm three-quarter view), gold rim light. COLLECT symbol, reel 5 only.
    SULLY: function () {
      return svg('<rect x="4" y="4" width="92" height="92" rx="14" fill="#0e1a2e" stroke="url(#hh-gold)" stroke-width="4"/>' +
        '<circle cx="50" cy="40" r="30" fill="url(#hh-glow)" opacity=".6"/>' +
        portraitBust(50, 18, 0.62) +
        '<rect x="12" y="72" width="76" height="17" rx="5" fill="url(#hh-gold)"/>' +
        '<text x="50" y="84.5" text-anchor="middle" font-size="9" font-weight="900" fill="#3a2706">COLLECT</text>', 'sym-sully');
    },
    // [ART PLACEHOLDER] The Hudson at water level: Manhattan skyline reflected,
    // a rescue boat crossing. Glide modifier symbol.
    HUDSON: function (cell, fmt) {
      var eff = cell && cell.effect ? { DOUBLE: 'x2', UPGRADE: 'UPGRADE', ADD: 'ADD' }[cell.effect] : 'HUDSON';
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="url(#hh-water)" stroke="#7fd1ff" stroke-width="3"/>' +
        skyline(10, 44, '#1d3346') +
        '<g opacity=".35" transform="translate(0 92) scale(1 -1)">' + skyline(10, 44, '#9cc7ef') + '</g>' +
        '<path d="M8 50 q10 -3 21 0 t21 0 t21 0 t21 0" stroke="#cfe6f5" stroke-width="1.4" fill="none"/>' +
        '<path d="M58 56 L80 56 L76 61 L62 61Z" fill="#f4f6f8"/><rect x="64" y="51" width="9" height="5" fill="#f4f6f8"/>' +
        '<text x="50" y="80" text-anchor="middle" font-size="' + (cell && cell.value ? 15 : 12) + '" font-weight="900" fill="#e8f6ff" filter="url(#hh-shadow)">' + (cell && cell.value ? fmt(cell.value) : 'HUDSON') + '</text>' +
        '<text x="50" y="20" text-anchor="middle" font-size="9" font-weight="900" fill="#7fd1ff">' + eff + '</text>', 'sym-hudson');
    },
    // [ART PLACEHOLDER] The river lit gold at sunset, particles rising. WIN ALL.
    GOLD: function () {
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="url(#hh-goldwater)" stroke="#fff3c4" stroke-width="3"/>' +
        skyline(10, 44, '#5a3a06') +
        '<path d="M8 50 q10 -3 21 0 t21 0 t21 0 t21 0" stroke="#fff3c4" stroke-width="1.6" fill="none"/>' +
        '<text x="50" y="72" text-anchor="middle" font-size="14" font-weight="900" fill="#fffbe8" filter="url(#hh-shadow)">WIN ALL</text>' +
        '<text x="50" y="20" text-anchor="middle" font-size="8" font-weight="900" fill="#5a3a06">GOLDEN HUDSON</text>', 'sym-gold');
    },
    // [ART PLACEHOLDER] Overhead-panel APU switch, green AVAIL light.
    APU: function () {
      return svg('<rect x="5" y="5" width="90" height="90" rx="14" fill="#1b2330" stroke="#6fe39a" stroke-width="3"/>' +
        '<rect x="28" y="24" width="44" height="30" rx="4" fill="#0b0f15" stroke="#59657a" stroke-width="2"/>' +
        '<text x="50" y="37" text-anchor="middle" font-size="10" font-weight="900" fill="#e8eef7">APU</text>' +
        '<text x="50" y="49" text-anchor="middle" font-size="8" font-weight="900" fill="#6fe39a">AVAIL</text>' +
        label('RESPINS RESET', 76, 8, '#6fe39a'), 'sym-apu');
    }
  };

  // Generic Manhattan-like skyline (no specific buildings, safe placeholder).
  function skyline(x0, base, color) {
    var xs = [0, 6, 10, 16, 22, 27, 33, 38, 44, 50, 55, 61, 66, 72, 76];
    var hs = [10, 16, 12, 22, 14, 28, 18, 12, 24, 15, 20, 11, 17, 9, 13];
    var s = '<g fill="' + color + '">';
    xs.forEach(function (x, i) { s += '<rect x="' + (x0 + x) + '" y="' + (base - hs[i]) + '" width="' + (i % 3 === 1 ? 5 : 6) + '" height="' + hs[i] + '"/>'; });
    return s + '</g>';
  }

  /* Head and shoulders, used by the COLLECT symbol and the dialogue card.
   * [ART PLACEHOLDER] Replace with a photoreal 3D bust built from 2009 news
   * photography of Capt. Sullenberger: white hair, white moustache, calm eyes. */
  function portraitBust(cx, top, s) {
    return '<g transform="translate(' + cx + ' ' + top + ') scale(' + s + ')">' +
      '<path d="M-42 92 Q-40 56 -14 50 L14 50 Q40 56 42 92Z" fill="url(#hh-navy)"/>' +
      '<path d="M-10 50 L0 72 L10 50Z" fill="#f4f6f8"/><path d="M-3 54 L0 76 L3 54Z" fill="#1d2740"/>' +
      '<rect x="-30" y="62" width="10" height="3" fill="url(#hh-gold)"/>' +
      '<rect x="-8" y="36" width="16" height="16" fill="#d8ad8e"/>' +
      '<ellipse cx="0" cy="18" rx="20" ry="24" fill="url(#hh-skin)"/>' +
      '<path d="M-21 10 Q-22 -10 0 -10 Q22 -10 21 10 Q16 -2 0 -2 Q-16 -2 -21 10Z" fill="#eef0f2"/>' +
      '<path d="M-21 10 Q-23 22 -19 26 L-19 12Z M21 10 Q23 22 19 26 L19 12Z" fill="#e3e6ea"/>' +
      '<path d="M-10 31 Q0 26 10 31 Q8 36 0 34 Q-8 36 -10 31Z" fill="#f2f3f5"/>' +
      '<g fill="#2a2420"><ellipse cx="-8" cy="16" rx="2.2" ry="1.6"/><ellipse cx="8" cy="16" rx="2.2" ry="1.6"/></g>' +
      '<path d="M-13 11 L-4 11 M4 11 L13 11" stroke="#bfc4ca" stroke-width="1.8"/>' +
      '<path d="M0 17 L-2 26 L2 26" stroke="#b2826a" stroke-width="1.2" fill="none"/>' +
      '</g>';
  }

  /* Full-body walk-on figure (viewBox 0 0 200 480).
   * [ART PLACEHOLDER] Final: photoreal 3D Capt. Sullenberger, 2009 captain's
   * uniform (navy jacket, four gold sleeve stripes, wings, white shirt, tie),
   * mocap walk: measured, unhurried, upright. Not a caricature. See README. */
  function sullyFigure() {
    return '<svg class="sully-svg" viewBox="0 0 200 480" aria-hidden="true">' +
      '<ellipse cx="100" cy="470" rx="58" ry="8" fill="#000" opacity=".35"/>' +
      // back leg / arm (animated by CSS)
      '<g class="leg leg-back"><path d="M92 270 L84 440 L104 440 L108 270Z" fill="#141c2e"/><path d="M80 438 L110 438 Q114 452 104 454 L78 454 Q74 446 80 438Z" fill="#050608"/></g>' +
      '<g class="arm arm-back"><path d="M70 130 Q60 190 66 250 L80 250 Q78 190 84 136Z" fill="#141c2e"/><rect x="64" y="236" width="18" height="6" fill="url(#hh-gold)"/><rect x="64" y="244" width="18" height="3" fill="url(#hh-gold)"/><ellipse cx="73" cy="258" rx="8" ry="10" fill="#d8ad8e"/></g>' +
      // torso
      '<path d="M66 124 Q100 108 134 124 L140 280 L60 280Z" fill="url(#hh-navy)"/>' +
      '<path d="M88 116 L100 170 L112 116Z" fill="#f4f6f8"/><path d="M96 120 L100 178 L104 120Z" fill="#1d2740"/>' +
      '<path d="M88 116 L80 200 L100 170Z M112 116 L120 200 L100 170Z" fill="#1b2540"/>' +
      '<path d="M118 146 C112 143 106 143 102 144 C106 146 110 148 116 150Z M124 146 C130 143 136 143 140 144" fill="url(#hh-gold)" transform="translate(-6 0)"/>' +
      '<g fill="#c9a24a"><circle cx="100" cy="200" r="2.4"/><circle cx="100" cy="226" r="2.4"/><circle cx="100" cy="252" r="2.4"/></g>' +
      // front leg
      '<g class="leg leg-front"><path d="M100 270 L104 440 L124 440 L116 270Z" fill="#1a2338"/><path d="M100 438 L130 438 Q134 452 124 454 L98 454 Q94 446 100 438Z" fill="#07090c"/></g>' +
      // head
      '<g class="sully-head"><rect x="91" y="94" width="18" height="20" fill="#d1a385"/>' +
      '<ellipse cx="100" cy="72" rx="24" ry="29" fill="url(#hh-skin)"/>' +
      '<path d="M75 64 Q74 38 100 38 Q126 38 125 64 Q119 48 100 48 Q81 48 75 64Z" fill="#eef0f2"/>' +
      '<path d="M75 64 Q73 78 78 84 L78 66Z M125 64 Q127 78 122 84 L122 66Z" fill="#e3e6ea"/>' +
      '<path d="M88 88 Q100 82 112 88 Q110 94 100 92 Q90 94 88 88Z" fill="#f2f3f5"/>' +
      '<g fill="#2a2420"><ellipse cx="91" cy="70" rx="2.4" ry="1.8"/><ellipse cx="109" cy="70" rx="2.4" ry="1.8"/></g>' +
      '<path d="M84 64 L96 64 M104 64 L116 64" stroke="#bfc4ca" stroke-width="2"/>' +
      '<path d="M100 71 L98 81 L102 81" stroke="#b2826a" stroke-width="1.4" fill="none"/></g>' +
      // front arm
      '<g class="arm arm-front"><path d="M128 130 Q142 190 134 250 L120 250 Q124 190 116 136Z" fill="#1a2338"/><rect x="118" y="236" width="18" height="6" fill="url(#hh-gold)"/><rect x="118" y="244" width="18" height="3" fill="url(#hh-gold)"/><ellipse cx="127" cy="258" rx="8" ry="10" fill="#d8ad8e"/></g>' +
      '</svg>';
  }

  /* Canvas airliner for the cinematics. Nose to the right.
   * [ART PLACEHOLDER] Final: rendered A320 (N106US-inspired, livery removed
   * or fictionalised), wet-water shader on ditching, engine heat shimmer. */
  function drawAirliner(ctx, x, y, scale, angle, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    var g = ctx.createLinearGradient(0, -5, 0, 5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.6, '#d9dee6'); g.addColorStop(1, '#8d97a6');
    ctx.fillStyle = g; ctx.strokeStyle = '#4d5664'; ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(-40, 2); ctx.quadraticCurveTo(-42, -3, -36, -4); ctx.lineTo(28, -4);
    ctx.quadraticCurveTo(38, -4, 42, 0); ctx.quadraticCurveTo(38, 4, 28, 4); ctx.lineTo(-34, 4);
    ctx.quadraticCurveTo(-40, 4, -40, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9d1dc';
    ctx.beginPath(); ctx.moveTo(-36, -4); ctx.lineTo(-42, -20); ctx.lineTo(-34, -20); ctx.lineTo(-24, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b8c2cf';
    ctx.beginPath(); ctx.moveTo(-6, 1); ctx.lineTo(-18, 14); ctx.lineTo(-11, 14); ctx.lineTo(8, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a94a3'; ctx.fillRect(-12, 4, 11, 5);
    if (opts.engines) { // engines restarted: exhaust glow
      var eg = ctx.createRadialGradient(-14, 6.5, 0, -14, 6.5, 10);
      eg.addColorStop(0, 'rgba(255,220,150,.95)'); eg.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(-16, 6.5, 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#20304a'; ctx.fillRect(33, -3, 4, 2);
    ctx.fillStyle = '#3b4a63';
    for (var wx = -28; wx <= 20; wx += 6) ctx.fillRect(wx, -2, 2.6, 2);
    ctx.restore();
  }

  function goose(size) {
    return '<svg viewBox="-40 -40 80 80" width="' + size + '" height="' + size + '" class="flock-goose"><g transform="rotate(-6)">' +
      '<path d="M-26 0 Q-6 -8 14 -2 Q20 2 14 6 Q-6 10 -26 4Z" fill="#6b5b49"/>' +
      '<path class="wing" d="M-14 0 Q-30 -30 -8 -32 Q2 -14 6 -2Z" fill="#4e4236"/>' +
      '<path d="M14 -2 Q26 -10 30 -18" stroke="#141414" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="32" cy="-20" rx="6" ry="4" fill="#141414"/><path d="M28 -20 Q31 -16 34 -19" stroke="#f4f4f4" stroke-width="2.2" fill="none"/></g></svg>';
  }

  var ART = {
    DEFS: DEFS,
    symbol: function (sym, cell, fmt) { return (SYMBOL_ART[sym] || SYMBOL_ART.QRH)(cell, fmt || String); },
    sullyFigure: sullyFigure,
    portrait: function () { return '<svg viewBox="0 0 100 100" class="portrait-svg">' + portraitBust(50, 16, .7) + '</svg>'; },
    drawAirliner: drawAirliner,
    goose: goose,
    skylineSvg: function () {
      // Background skyline across the stage (generic, unbranded).
      var s = '<svg viewBox="0 0 1000 200" preserveAspectRatio="none" class="bg-skyline-svg">', x = 0, i = 0;
      while (x < 1000) {
        var w = 18 + ((i * 37) % 30), h = 30 + ((i * 53) % 110) + (x > 380 && x < 520 ? 40 : 0);
        s += '<rect x="' + x + '" y="' + (200 - h) + '" width="' + w + '" height="' + h + '" fill="#1b2c40"/>';
        if (i % 2) for (var wy = 200 - h + 6; wy < 196; wy += 10) s += '<rect x="' + (x + 4) + '" y="' + wy + '" width="' + (w - 8) + '" height="2" fill="#f7d58a" opacity="' + (0.15 + ((i + wy) % 5) / 12) + '"/>';
        x += w + 2; i++;
      }
      return s + '</svg>';
    }
  };

  root.HH_ART = ART;
})(window);
