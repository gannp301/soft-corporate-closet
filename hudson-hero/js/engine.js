/* =============================================================================
 * HUDSON HERO — engine.js
 * -----------------------------------------------------------------------------
 * Pure game math. No DOM, no timers, no audio. The browser UI (game.js) and
 * the RTP simulator (tools/simulate.js) both call these functions, so what
 * the simulator measures is exactly what the player gets.
 *
 * All prize amounts are in x total bet. Jackpot meters are passed in as a
 * plain object and mutated in place (contribute / reset on award).
 *
 * Grid layout: grid[reel][row], reels 0-4 left to right, rows 0-2 top down.
 * Glide board index: idx = reel * 3 + row.
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else root.HHEngine = factory(root.HH_CONFIG);
})(typeof window !== 'undefined' ? window : this, function (CONFIG) {
  'use strict';

  var REELS = CONFIG.grid.reels, ROWS = CONFIG.grid.rows, CELLS = REELS * ROWS;
  var SYM = CONFIG.symbols;
  var PAYING = Object.keys(SYM).filter(function (k) { return SYM[k].kind === 'low' || SYM[k].kind === 'high'; });

  /* ------------------------------------------------------------- RNG */
  // Seedable PRNG for the simulator. The browser uses crypto-backed random.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function cryptoRng() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      return function () { crypto.getRandomValues(buf); return buf[0] / 4294967296; };
    }
    return Math.random;
  }

  // Weighted tables: [{key, w}] -> {keys, cum, total}
  function table(obj) {
    var keys = [], cum = [], t = 0;
    Object.keys(obj).forEach(function (k) { if (obj[k] > 0) { t += obj[k]; keys.push(k); cum.push(t); } });
    return { keys: keys, cum: cum, total: t };
  }
  function tableFromList(list, keyFn) {
    var keys = [], cum = [], t = 0;
    list.forEach(function (e) { t += e.w; keys.push(keyFn ? keyFn(e) : e); cum.push(t); });
    return { keys: keys, cum: cum, total: t };
  }
  function pick(tb, rng) {
    var r = rng() * tb.total;
    for (var i = 0; i < tb.cum.length; i++) if (r < tb.cum[i]) return tb.keys[i];
    return tb.keys[tb.keys.length - 1];
  }

  // Reel tables per set (base, free, freeBuy), built on first use.
  var REEL_TABLES = {}, REEL_TABLES_NO_MEDAL = {};
  function reelTables(set) {
    if (!REEL_TABLES[set]) {
      REEL_TABLES[set] = CONFIG.reels[set].map(table);
      // Same reels with MEDAL removed, used to redraw a second medal on one reel.
      REEL_TABLES_NO_MEDAL[set] = CONFIG.reels[set].map(function (w) {
        var c = {}; Object.keys(w).forEach(function (k) { if (k !== 'MEDAL') c[k] = w[k]; }); return table(c);
      });
    }
    return REEL_TABLES[set];
  }
  var PLANE_TABLES = {
    base: tableFromList(CONFIG.planeValues.base),
    glide: tableFromList(CONFIG.planeValues.glide),
    glideNoJp: tableFromList(CONFIG.planeValues.glide.filter(function (e) { return !e.jp; }))
  };
  var SILENCE_TABLE = tableFromList(CONFIG.silencePays.prizes, function (e) { return e.x; });
  var HUDSON_TABLE = tableFromList(CONFIG.glide.hudsonEffects, function (e) { return e.id; });
  var GOLD_TABLE = tableFromList(CONFIG.glide.goldJackpot, function (e) { return e.jp; });
  var UPGRADE_TABLE = tableFromList(CONFIG.glide.upgradeWheel, function (e) { return e.x; });
  var FL = CONFIG.flock, MG = CONFIG.miniGames;
  var COLOR_TABLE = table(FL.order.reduce(function (o, k) { o[k] = FL.colors[k].w; return o; }, {}));
  var TIP_TABLE = tableFromList(FL.tipGames, function (e) { return e.n; });
  var WHEEL_TABLE = tableFromList(MG.WHEEL.segments.map(function (e, i) { return { i: i, w: e.w }; }), function (e) { return e.i; });
  var PICK_TABLE = tableFromList(MG.CHECKLIST.tiers, function (e) { return e.jp; });

  /* -------------------------------------------------------- jackpots */
  function newMeters() {
    var m = {};
    Object.keys(CONFIG.jackpots).forEach(function (k) { m[k] = CONFIG.jackpots[k].seed; });
    return m;
  }
  // Called once per PAID spin (not free spins, not glide respins).
  function contribute(meters, betMultiple) {
    var bm = betMultiple || 1;
    Object.keys(CONFIG.jackpots).forEach(function (k) {
      var j = CONFIG.jackpots[k];
      if (j.progressive) meters[k] += j.rate * bm;
    });
  }
  function jackpotValue(meters, tier) {
    return CONFIG.jackpots[tier].progressive ? meters[tier] : CONFIG.jackpots[tier].seed;
  }
  // Pays the jackpot and resets a progressive to its seed.
  function awardJackpot(meters, tier) {
    var x = jackpotValue(meters, tier);
    if (CONFIG.jackpots[tier].progressive) meters[tier] = CONFIG.jackpots[tier].seed;
    return x;
  }

  // ctx.payScale: the denomination's PAYTABLE scale (1 at the top
  // denomination). Like a real cabinet's per-denomination par sheet it
  // changes the line pays only; feature values and jackpots stay round.
  function scaleOf(ctx) { return ctx && ctx.payScale ? ctx.payScale : 1; }
  function newPlane(tb, rng) {
    var e = pick(tb, rng);
    return e.jp ? { jp: e.jp, value: 0 } : { jp: null, value: e.v };
  }

  /* ---------------------------------------------------------- spins
   * Draws one 5x3 screen. Base game = takeoff & climb-out from LaGuardia.
   * opts.free: use the free-spin reel set and expanding wilds. */
  function drawGrid(set, rng) {
    var grid = [];
    for (var r = 0; r < REELS; r++) {
      var col = [], medal = false;
      for (var y = 0; y < ROWS; y++) {
        var s = pick(reelTables(set)[r], rng);
        if (s === 'MEDAL') {
          if (medal) s = pick(REEL_TABLES_NO_MEDAL[set][r], rng); // max one per reel
          else medal = true;
        }
        col.push({ sym: s });
      }
      grid.push(col);
    }
    return grid;
  }

  // 243 ways, left to right. Wild substitutes for paying symbols only.
  function evaluateWays(grid, multiplier, scale) {
    var wins = [], total = 0, mult = (multiplier || 1) * (scale || 1);
    PAYING.forEach(function (s) {
      var ways = 1, len = 0, positions = [], allWild = true;
      for (var r = 0; r < REELS; r++) {
        var n = 0;
        for (var y = 0; y < ROWS; y++) {
          var c = grid[r][y].sym;
          if (c === s || c === 'WILD') { n++; positions.push([r, y]); if (c === s) allWild = false; }
        }
        if (!n) break;
        ways *= n; len++;
      }
      if (len >= 3 && !allWild) {
        // Trim positions to the reels that count.
        positions = positions.filter(function (p) { return p[0] < len; });
        var pay = SYM[s].pays[len - 3] * ways * mult;
        wins.push({ sym: s, len: len, ways: ways, payX: pay, positions: positions });
        total += pay;
      }
    });
    return { wins: wins, totalX: total };
  }

  function spin(ctx, opts) {
    opts = opts || {};
    // opts.set: a free-spin reel set other than 'free' (the bought round uses 'freeBuy').
    var rng = ctx.rng, set = opts.free ? (opts.set && CONFIG.reels[opts.set] ? opts.set : 'free') : 'base';
    // opts.grid: TEST LAB ONLY. A fixed screen of {sym, value?, jp?} cells,
    // evaluated with exactly the same rules. Never used in normal play.
    var grid = opts.grid ? opts.grid.map(function (col) { return col.map(function (c) { return { sym: c.sym, value: c.value, jp: c.jp, color: c.color }; }); }) : drawGrid(set, rng);

    // Free spins: every wild on reels 2-5 expands to cover its reel.
    var expanded = [], multiplier = 1;
    var preExpand = {};
    if (opts.free) {
      for (var r = 1; r < REELS; r++) {
        if (grid[r].some(function (c) { return c.sym === 'WILD'; })) {
          expanded.push(r);
          preExpand[r] = grid[r].map(function (c) { return { sym: c.sym, value: c.sym === 'PLANE' ? 1 : undefined }; });
          grid[r] = grid[r].map(function () { return { sym: 'WILD' }; });
        }
      }
      if (expanded.length) multiplier = CONFIG.freeSpins.wildMultiplierEach * expanded.length;
    }

    // Planes carry values (the visual language of the coming glide).
    var planeTb = opts.free ? PLANE_TABLES.glide : PLANE_TABLES.base;
    var geese = 0, medals = 0, sullys = 0, planes = [];
    var colored = {}; FL.order.forEach(function (k) { colored[k] = []; });
    for (r = 0; r < REELS; r++) for (var y = 0; y < ROWS; y++) {
      var c = grid[r][y];
      if (c.sym === 'PLANE') {
        if (c.value == null && !c.jp) { var p = newPlane(planeTb, rng); c.value = p.value; c.jp = p.jp; }
        if (c.jp) c.value = 0;
        planes.push([r, y]);
      }
      else if (c.sym === 'GOOSE') {
        geese++;
        // Banded geese (the flocks): base game only.
        if (opts.free) c.color = null;
        else if (!opts.grid && rng() < FL.colorChance) c.color = pick(COLOR_TABLE, rng);
        if (c.color) colored[c.color].push([r, y]);
      }
      else if (c.sym === 'MEDAL') medals++;
      else if (c.sym === 'SULLY') sullys++;
    }

    var ways = evaluateWays(grid, multiplier, scaleOf(ctx));
    var result = {
      grid: grid, free: !!opts.free, expanded: expanded, preExpand: preExpand, multiplier: multiplier,
      wins: ways.wins, waysX: ways.totalX,
      geese: geese, medals: medals,
      collect: null,
      glideTrigger: geese >= CONFIG.glide.triggerGeese,
      freeTrigger: medals >= CONFIG.freeSpins.triggerMedals,
      colored: colored,   // {BLUE: [[r,y]...], ...} banded geese on screen
      miniTrigger: [],    // colours with 3+ on screen: play that mini game now
      flockAdds: []       // [{color, pos}] geese that fly up to their flock
    };
    // Flocks: a Bird Strike screen uses its geese on the airliner.
    if (!result.glideTrigger) FL.order.forEach(function (k) {
      if (colored[k].length >= FL.sameColorTrigger) result.miniTrigger.push(k);
      else colored[k].forEach(function (pos) { result.flockAdds.push({ color: k, pos: pos }); });
    });

    // Captain Collect: Sully on reel 5 collects every plane value on screen
    // (the Monopoly-Man role: he walks over and picks them up).
    if (sullys && planes.length) {
      var collected = [], sum = 0;
      planes.forEach(function (pos) {
        var cell = grid[pos[0]][pos[1]];
        var x = cell.jp ? awardJackpot(ctx.meters, cell.jp) : cell.value;
        collected.push({ pos: pos, x: x, jp: cell.jp });
        sum += x;
      });
      result.collect = { sullys: sullys, items: collected, totalX: sum * sullys };
    }
    result.totalX = result.waysX + (result.collect ? result.collect.totalX : 0);
    return result;
  }

  /* ---------------------------------------------------------- GLIDE
   * Hold & Spin board fill. Story: both engines are out; the plane glides
   * powerless toward the river. Every respin the altitude drops. Planes lock
   * with values, Hudson Rivers modify the board, MAYDAY restarts the respins.
   * Ends with a water landing, or (full board) engines restart: fly-away. */
  function glideFromSpin(spinResult, ctx) {
    var cells = new Array(CELLS).fill(null);
    var g = spinResult.grid;
    for (var r = 0; r < REELS; r++) for (var y = 0; y < ROWS; y++) {
      var c = g[r][y], idx = r * ROWS + y;
      if (c.sym === 'GOOSE') {
        // The flock strikes: each goose becomes a descending plane with a value.
        var p = newPlane(PLANE_TABLES.glide, ctx.rng);
        cells[idx] = { type: 'PLANE', value: p.value, jp: p.jp, fromGoose: true };
      } else if (c.sym === 'PLANE') {
        cells[idx] = { type: 'PLANE', value: c.value, jp: c.jp };
      }
    }
    return newGlide(cells, {});
  }

  // Bonus buy: a fresh board with N planes in random cells.
  function glideFromBuy(ctx, startPlanes, hudsonBoost) {
    var cells = new Array(CELLS).fill(null), free = [];
    for (var i = 0; i < CELLS; i++) free.push(i);
    for (var n = 0; n < startPlanes; n++) {
      var k = Math.floor(ctx.rng() * free.length), idx = free.splice(k, 1)[0];
      var p = newPlane(PLANE_TABLES.glide, ctx.rng);
      cells[idx] = { type: 'PLANE', value: p.value, jp: p.jp };
    }
    return newGlide(cells, { hudsonBoost: hudsonBoost });
  }

  function newGlide(cells, opts) {
    return {
      cells: cells,
      respins: CONFIG.glide.respins,
      hudsonBoost: opts.hudsonBoost || 1,
      landBoost: 1,        // debug/test only; always 1 in play
      script: null,        // TEST LAB ONLY: forced landings per respin (see glideStep)
      winAllX: 0,
      collectX: 0,         // Gold Hudson collects, paid as they happen
      jackpots: [],        // jackpots awarded during the feature [{tier, x}]
      respinCount: 0,
      done: false,
      full: false
    };
  }

  function lockedCount(st) { return st.cells.filter(Boolean).length; }
  function creditSum(st) {
    return st.cells.reduce(function (s, c) { return s + (c && !c.jp ? c.value : 0); }, 0);
  }
  function capX(x) { return Math.min(x, CONFIG.maxCellX); }

  // One respin. Returns the events, in order, for the UI to animate.
  function glideStep(st, ctx) {
    if (st.done) return null;
    var rng = ctx.rng, L = CONFIG.glide.land, ev = { landed: [], effects: [], mayday: [], winAll: [] };
    var pg = L.GOLD * st.hudsonBoost, ph = L.HUDSON * st.hudsonBoost;
    var maydays = 0;

    st.respinCount++;
    // TEST LAB ONLY: st.script[n] lists what lands on respin n+1, as
    // {idx, type: 'PLANE'|'HUDSON'|'GOLD'|'MAYDAY', value, jp, effect, tier}.
    // Past the end of the script nothing lands, so the feature winds down.
    if (st.script) {
      (st.script[st.respinCount - 1] || []).forEach(function (f) {
        if (st.cells[f.idx]) return;
        if (f.type === 'MAYDAY') { ev.mayday.push(f.idx); return; }
        if (f.type === 'PLANE') {
          st.cells[f.idx] = { type: 'PLANE', value: f.jp ? 0 : f.value, jp: f.jp || null };
          ev.landed.push(f.idx);
        } else st.cells[f.idx] = { type: f.type, value: 0, jp: null, pending: true, effect: f.type === 'HUDSON' ? f.effect : undefined, forceValue: f.value, forceTier: f.tier, forceAdd: f.add };
      });
    }
    for (var i = 0; i < CELLS && !st.script; i++) {
      if (st.cells[i]) continue;
      var r = rng();
      if (r < pg) st.cells[i] = { type: 'GOLD', value: 0, jp: null, pending: true };
      else if (r < pg + ph) st.cells[i] = { type: 'HUDSON', value: 0, jp: null, pending: true, effect: pick(HUDSON_TABLE, rng) }; // its colour shows the kind as it lands
      else if (r < pg + ph + L.PLANE * st.landBoost) {
        var p = newPlane(PLANE_TABLES.glide, rng);
        st.cells[i] = { type: 'PLANE', value: p.value, jp: p.jp };
        ev.landed.push(i);
        if (ctx.meters) ctx.meters.GRAND += CONFIG.glide.planeContributionX;
      } else if (r < pg + ph + L.PLANE * st.landBoost + L.MAYDAY && maydays < CONFIG.glide.maxMaydayPerRespin) {
        maydays++; ev.mayday.push(i); // MAYDAY: power for the instruments, respins reset (not locked)
      }
    }

    // Board as it looks before any Hudson River resolves (UI replays mods).
    ev.before = snapshot(st);
    ev.mods = [];

    // Hudson Rivers resolve after the new planes, left to right.
    for (i = 0; i < CELLS; i++) {
      var c = st.cells[i];
      if (!c || !c.pending) continue;
      delete c.pending;
      ev.landed.push(i);
      if (c.type === 'HUDSON') {
        c.value = c.forceValue != null ? c.forceValue : newPlane(PLANE_TABLES.glideNoJp, rng).value; // a rescue boat carries a value
        var eff = c.effect || pick(HUDSON_TABLE, rng), extra = {};
        c.effect = eff;
        if (eff === 'DOUBLE') {          // Blue: x2 every other credit value
          st.cells.forEach(function (o, j) { if (o && !o.jp && j !== i) o.value = capX(o.value * 2); });
        } else if (eff === 'UPGRADE') {  // Silver: the wheel's amount onto every other credit value
          var add = c.forceAdd != null ? c.forceAdd : pick(UPGRADE_TABLE, rng);
          extra.add = add;
          st.cells.forEach(function (o, j) { if (o && !o.jp && j !== i) o.value = capX(o.value + add); });
        } else if (eff === 'COLLECT') {  // Gold: every credit value on the board (its own too) pays now
          extra.x = creditSum(st);
          st.collectX += extra.x;
        }
        ev.effects.push({ idx: i, effect: eff });
        ev.mods.push({ kind: 'hudson', idx: i, effect: eff, add: extra.add, x: extra.x, after: snapshot(st) });
      } else if (c.type === 'GOLD') {
        // WIN ALL: pays every visible credit value now, plus a jackpot.
        var all = creditSum(st);
        var tier = c.forceTier || pick(GOLD_TABLE, rng);
        var jx = ctx.meters ? awardJackpot(ctx.meters, tier) : CONFIG.jackpots[tier].seed;
        st.winAllX += all;
        st.jackpots.push({ tier: tier, x: jx, source: 'gold' });
        ev.winAll.push({ idx: i, x: all, tier: tier, jx: jx });
        ev.mods.push({ kind: 'gold', idx: i, x: all, tier: tier, jx: jx, after: snapshot(st) });
      }
    }

    if (ev.landed.length || ev.mayday.length) st.respins = CONFIG.glide.respins;
    else st.respins--;
    if (lockedCount(st) === CELLS) { st.full = true; st.done = true; }
    else if (st.respins <= 0) st.done = true;
    ev.respins = st.respins; ev.done = st.done; ev.full = st.full;
    return ev;
  }

  function snapshot(st) {
    return st.cells.map(function (c) { return c ? { type: c.type, value: c.value, jp: c.jp, effect: c.effect || null, pending: !!c.pending } : null; });
  }

  // Pays out the board. Jackpot planes are awarded at the current meter.
  function glideFinish(st, ctx) {
    var creditsX = creditSum(st), jps = st.jackpots.slice();
    st.cells.forEach(function (c) {
      if (c && c.jp) jps.push({ tier: c.jp, x: ctx.meters ? awardJackpot(ctx.meters, c.jp) : CONFIG.jackpots[c.jp].seed, source: 'plane' });
    });
    if (st.full) {
      var t = CONFIG.glide.fullBoardJackpot;
      jps.push({ tier: t, x: ctx.meters ? awardJackpot(ctx.meters, t) : CONFIG.jackpots[t].seed, source: 'fullboard' });
    }
    var jpX = jps.reduce(function (s, j) { return s + j.x; }, 0);
    return {
      creditsX: creditsX, winAllX: st.winAllX, collectX: st.collectX, jackpots: jps, jackpotX: jpX,
      totalX: creditsX + st.winAllX + st.collectX + jpX, full: st.full, locked: lockedCount(st)
    };
  }

  // Runs a whole glide without animation (simulator, autoplay fast paths).
  function runGlide(st, ctx) {
    while (!st.done) glideStep(st, ctx);
    return glideFinish(st, ctx);
  }

  /* ------------------------------------------------- THE SILENCE PAYS
   * The 23 seconds of cockpit silence after the bird strike. Every second
   * is an independent roll: rarely, the machine pays during the silence.
   * Returns one entry per second: 0, or a prize in x total bet. */
  function silenceRolls(ctx) {
    var cfg = CONFIG.silencePays, out = [];
    for (var i = 0; i < cfg.seconds; i++) out.push(ctx.rng() < cfg.perSecond ? pick(SILENCE_TABLE, ctx.rng) : 0);
    return out;
  }

  /* ------------------------------------------- SILENCE METER (free games)
   * A progressive meter of "seconds of silence", one per bet level. Each
   * PAID spin adds a little (more coin-in, more seconds); it pays free games
   * when it reaches 0:23, then starts again from zero. Like a must-hit-by
   * meter, it cannot hit before enough has been played at that bet.
   * Returns { value, award }. */
  function meterStep(ctx, value) {
    var m = CONFIG.silenceMeter;
    var add = (m.target / m.meanSpins) * (1 + m.jitter * (2 * ctx.rng() - 1));
    value = (value || 0) + add;
    if (value >= m.target) return { value: 0, award: true };
    return { value: value, award: false };
  }

  /* ------------------------------------------------------------ FLOCKS
   * jars: {BLUE: n, SILVER: n, GOLD: n}, one set per bet level. Each banded
   * goose adds one bird; a full flock takes off and pays 1-3 mini games of
   * its colour, then starts again from zero. Returns the tips in order. */
  function newFlocks() { var j = {}; FL.order.forEach(function (k) { j[k] = 0; }); return j; }
  function flockStep(jars, adds, rng) {
    var tips = [];
    adds.forEach(function (a, i) {
      jars[a.color] = (jars[a.color] || 0) + 1;
      if (jars[a.color] >= FL.colors[a.color].size) {
        jars[a.color] = 0;
        tips.push({ color: a.color, games: pick(TIP_TABLE, rng), at: i });
      }
    });
    return tips;
  }

  /* -------------------------------------------------------- MINI GAMES
   * Each returns its full outcome up front (the UI only reveals it).
   * Jackpots pay at the meter and reset it, like the Glide. */
  function jpPay(ctx, tier) { return ctx.meters ? awardJackpot(ctx.meters, tier) : CONFIG.jackpots[tier].seed; }
  function playMini(color, ctx) {
    var game = FL.colors[color].game, rng = ctx.rng;
    if (game === 'FERRY') {
      var L = MG.FERRY.ladder, step = 0;
      while (step < L.length - 1 && rng() < MG.FERRY.advance) step++;
      return { color: color, game: game, step: step, ladder: L.slice(), x: L[step], jackpot: null };
    }
    if (game === 'WHEEL') {
      var i = pick(WHEEL_TABLE, rng), sg = MG.WHEEL.segments[i];
      return { color: color, game: game, seg: i, x: sg.jp ? jpPay(ctx, sg.jp) : sg.x, jackpot: sg.jp || null };
    }
    // CHECKLIST: the winner is drawn first; the reveal order is dressing.
    var tier = pick(PICK_TABLE, rng), tiers = MG.CHECKLIST.tiers.map(function (t) { return t.jp; });
    var seq = [], count = {};
    tiers.forEach(function (t) { count[t] = t === tier ? 2 : Math.floor(rng() * 3); for (var k = 0; k < count[t]; k++) seq.push(t); });
    for (var a = seq.length - 1; a > 0; a--) { var b = Math.floor(rng() * (a + 1)), tmp = seq[a]; seq[a] = seq[b]; seq[b] = tmp; }
    seq.push(tier); // the third match is always the last pick
    // The cards never picked, for the reveal at the end.
    var rest = [];
    tiers.forEach(function (t) { for (var k = (t === tier ? 3 : count[t]); k < 3; k++) rest.push(t); });
    for (a = rest.length - 1; a > 0; a--) { b = Math.floor(rng() * (a + 1)); tmp = rest[a]; rest[a] = rest[b]; rest[b] = tmp; }
    return { color: color, game: game, picks: seq, rest: rest, jackpot: tier, x: jpPay(ctx, tier) };
  }

  /* ---------------------------------------------------------- gamble
   * "Altitude Check": will the next altimeter readout be above or below the
   * line? A fair 50/50 (gamble RTP is exactly 100%). */
  function altitudeCheck(rng) {
    var above = rng() < 0.5;
    var t = CONFIG.gamble.threshold;
    var ft = above ? t + 1 + Math.floor(rng() * 3000) : Math.floor(rng() * t);
    return { above: above, feet: ft };
  }

  return {
    CONFIG: CONFIG, REELS: REELS, ROWS: ROWS, CELLS: CELLS, PAYING: PAYING,
    mulberry32: mulberry32, cryptoRng: cryptoRng,
    newMeters: newMeters, contribute: contribute, jackpotValue: jackpotValue, awardJackpot: awardJackpot,
    spin: spin, evaluateWays: evaluateWays,
    glideFromSpin: glideFromSpin, glideFromBuy: glideFromBuy, glideStep: glideStep,
    glideFinish: glideFinish, runGlide: runGlide, creditSum: creditSum, lockedCount: lockedCount,
    altitudeCheck: altitudeCheck, silenceRolls: silenceRolls, meterStep: meterStep,
    newFlocks: newFlocks, flockStep: flockStep, playMini: playMini,
    randomSymbol: function (rng, set) { return pick(reelTables(set || 'base')[Math.floor(rng() * REELS)], rng); }
  };
});
