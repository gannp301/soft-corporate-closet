#!/usr/bin/env node
/* =============================================================================
 * HUDSON HERO — RTP simulator
 *   node hudson-hero/tools/simulate.js [spins=2000000] [seed=1549] [--scale=1]
 *
 * Plays the real engine (js/engine.js) with a seeded RNG and reports RTP by
 * source, feature frequencies and bonus-buy values. Jackpot meters run live:
 * they grow from contributions and pay at their current value.
 * Includes the 23-second silence pays (every Bird Strike) and the silence
 * free-games meter. Runs at pay scale 1 (top denomination) unless --scale is
 * given, then derives every denomination's RTP: the scale applies to line
 * (ways) pays only, so RTP(scale) = other + scale x lines. Prints the pay
 * scales that hit the target RTP for each denomination.
 * ========================================================================== */
'use strict';
var path = require('path');
var E = require(path.join(__dirname, '..', 'js', 'engine.js'));
var C = E.CONFIG;

var args = process.argv.slice(2);
var N = parseInt(args.find(function (a) { return /^\d+$/.test(a); }) || '2000000', 10);
var seedArg = args.filter(function (a) { return /^\d+$/.test(a); })[1];
var SEED = seedArg ? parseInt(seedArg, 10) : 1549;
var doBuys = true;
var scaleArg = args.find(function (a) { return /^--scale=/.test(a); });
var SCALE = scaleArg ? parseFloat(scaleArg.split("=")[1]) : C.denoms[C.denoms.length - 1].payScale; // default: the $1 pay table
var TARGETS = { 1: 88.0, 2: 89.5, 5: 91.0, 10: 92.5, 25: 94.0, 100: 95.6 }; // RTP % by denomination (cents)
function silenceX(ctx) { return E.silenceRolls(ctx).reduce(function (a, b) { return a + b; }, 0); }

function runFree(ctx, stats, count, set) {
  var total = 0, left = count, played = 0;
  while (left > 0 && played < 200) {
    left--; played++;
    var r = E.spin(ctx, { free: true, set: set });
    total += r.totalX;
    if (stats) { stats.fsWays += r.waysX; stats.fsCollect += r.collect ? r.collect.totalX : 0; }
    if (stats) stats.lineX += r.waysX;
    if (r.freeTrigger) left += C.freeSpins.retrigger;
    if (r.glideTrigger) {
      var sx = silenceX(ctx);
      var g = E.runGlide(E.glideFromSpin(r, ctx), ctx);
      total += g.totalX + sx;
      if (stats) { stats.fsGlides++; stats.fsGlideX += g.totalX; stats.silenceX += sx; tallyGlide(stats, g); }
    }
  }
  return total;
}

function tallyGlide(stats, g) {
  if (g.full) stats.fullBoards++;
  g.jackpots.forEach(function (j) { stats.jp[j.tier] = (stats.jp[j.tier] || 0) + 1; stats.jpX += j.x; });
  stats.winAllX += g.winAllX;
}

function main() {
  var ctx = { rng: E.mulberry32(SEED), meters: E.newMeters(), payScale: SCALE };
  var meter = 0, jars = E.newFlocks();
  var s = {
    bet: 0, lineX: 0, ways: 0, collect: 0, glideX: 0, freeX: 0, silenceX: 0, silenceHits: 0, meterX: 0, meterAwards: 0,
    hits: 0, glides: 0, frees: 0, collects: 0, fullBoards: 0, jp: {}, jpX: 0, winAllX: 0,
    fsWays: 0, fsCollect: 0, fsGlides: 0, fsGlideX: 0, maxWin: 0, big: 0,
    miniX: 0, mini: {}, miniGames: 0, miniTrig: 0, tips: 0, birds: 0
  };
  C.flock.order.forEach(function (k) { s.mini[k] = { n: 0, x: 0, trig: 0, tips: 0 }; });
  var t0 = Date.now();
  for (var i = 0; i < N; i++) {
    s.bet += 1;
    E.contribute(ctx.meters, 1);
    var r = E.spin(ctx, {});
    var win = r.totalX;
    s.ways += r.waysX; s.lineX += r.waysX;
    if (r.collect) { s.collect += r.collect.totalX; s.collects++; }
    if (r.glideTrigger) {
      var rolls = E.silenceRolls(ctx), sx = rolls.reduce(function (a, b) { return a + b; }, 0);
      if (sx > 0) s.silenceHits++;
      var g = E.runGlide(E.glideFromSpin(r, ctx), ctx);
      s.glides++; s.glideX += g.totalX; s.silenceX += sx; win += g.totalX + sx; tallyGlide(s, g);
    }
    if (r.freeTrigger) {
      var f = runFree(ctx, s, C.freeSpins.awarded);
      s.frees++; s.freeX += f; win += f;
    }
    // Flocks: 3+ of a colour plays now; the rest fly up; full flocks tip.
    var games = r.miniTrigger.slice();
    r.miniTrigger.forEach(function (k) { s.mini[k].trig++; s.miniTrig++; });
    s.birds += r.flockAdds.length;
    E.flockStep(jars, r.flockAdds, ctx.rng).forEach(function (t) { s.tips++; s.mini[t.color].tips++; for (var q = 0; q < t.games; q++) games.push(t.color); });
    if (games.length) s.miniSpins = (s.miniSpins || 0) + 1;
    games.forEach(function (k) { var m = E.playMini(k, ctx); s.mini[k].n++; s.mini[k].x += m.x; s.miniX += m.x; s.miniGames++; win += m.x; if (m.jackpot) { s.jp[m.jackpot] = (s.jp[m.jackpot] || 0) + 1; s.jpX += m.x; } });
    var ms = E.meterStep(ctx, meter); meter = ms.value;
    if (ms.award) { var mx = runFree(ctx, s, C.silenceMeter.freeSpins); s.meterAwards++; s.meterX += mx; win += mx; }
    if (win > 0) s.hits++;
    if (win >= 15) s.big++;
    if (win > s.maxWin) s.maxWin = win;
  }
  var dt = (Date.now() - t0) / 1000;
  var total = s.ways + s.collect + s.glideX + s.freeX + s.silenceX + s.meterX + s.miniX;
  function pct(x) { return (100 * x / s.bet).toFixed(2) + '%'; }
  console.log('Hudson Hero RTP simulation: ' + N.toLocaleString() + ' paid spins, seed ' + SEED + ', ' + dt.toFixed(1) + 's');
  console.log('  TOTAL RTP          ' + pct(total));
  console.log('    base ways        ' + pct(s.ways));
  console.log('    Captain Collect  ' + pct(s.collect) + '   (1 in ' + (N / s.collects).toFixed(1) + ' spins)');
  console.log('    Glide (bird str.)' + pct(s.glideX) + '   (1 in ' + (N / s.glides).toFixed(1) + ' spins, avg ' + (s.glideX / s.glides).toFixed(1) + 'x)');
  console.log('    Free spins       ' + pct(s.freeX) + '   (1 in ' + (N / s.frees).toFixed(1) + ' spins, avg ' + (s.freeX / s.frees).toFixed(1) + 'x; glides inside: ' + s.fsGlides + ')');
  console.log('    Silence pays     ' + pct(s.silenceX) + '   (in 1 of ' + (s.glides / Math.max(1, s.silenceHits)).toFixed(1) + ' Bird Strikes)');
  console.log('    Silence meter    ' + pct(s.meterX) + '   (free games 1 in ' + (N / Math.max(1, s.meterAwards)).toFixed(0) + ' spins)');
  console.log('    Flock mini games ' + pct(s.miniX) + '   (a mini game round 1 in ' + (N / Math.max(1, s.miniSpins)).toFixed(0) + ' spins; ' + (s.birds / N).toFixed(3) + ' birds/spin)');
  C.flock.order.forEach(function (k) { var m = s.mini[k]; console.log('      ' + (k + '      ').slice(0, 7) + pct(m.x) + '  games ' + m.n + ' (1 in ' + (N / Math.max(1, m.n)).toFixed(0) + '), avg ' + (m.x / Math.max(1, m.n)).toFixed(1) + 'x, 3+ trigger 1 in ' + (N / Math.max(1, m.trig)).toFixed(0) + ', flock take-off 1 in ' + (N / Math.max(1, m.tips)).toFixed(0)); });
  console.log('    of which jackpots' + pct(s.jpX) + '   win-all ' + pct(s.winAllX));
  console.log('  hit frequency      ' + (100 * s.hits / N).toFixed(2) + '%');
  console.log('  wins >= 15x        1 in ' + (N / s.big).toFixed(0));
  console.log('  full boards (HERO) ' + s.fullBoards + ' (1 in ' + (s.fullBoards ? (N / s.fullBoards).toFixed(0) : 'inf') + ' spins)');
  console.log('  jackpots           ' + JSON.stringify(s.jp));
  console.log('  max win            ' + s.maxWin.toFixed(1) + 'x');

  // Denominations: line pays scale, the rest does not.
  var T = 100 * total / s.bet, Lp = 100 * s.lineX / s.bet / SCALE, J = T - Lp * SCALE, rest = Lp;
  console.log('\nDenominations (line pays ' + Lp.toFixed(2) + '% at scale 1; everything else ' + J.toFixed(2) + '% fixed):');
  C.denoms.forEach(function (d) {
    var now = J + d.payScale * rest, tgt = TARGETS[d.cents], want = tgt ? (tgt - J) / rest : d.payScale;
    console.log('  ' + (d.label + '    ').slice(0, 5) + ' payScale ' + d.payScale.toFixed(3) + ' -> RTP ' + now.toFixed(2) + '%' + (tgt ? '   (for ' + tgt + '%: payScale ' + want.toFixed(3) + ')' : ''));
  });
  var out = {
    total: +(100 * total / s.bet).toFixed(2), base: +(100 * s.ways / s.bet).toFixed(2),
    silence: +(100 * s.silenceX / s.bet).toFixed(2), meter: +(100 * s.meterX / s.bet).toFixed(2), meterEvery: Math.round(N / Math.max(1, s.meterAwards)),
    collect: +(100 * s.collect / s.bet).toFixed(2), glide: +(100 * s.glideX / s.bet).toFixed(2),
    free: +(100 * s.freeX / s.bet).toFixed(2), mini: +(100 * s.miniX / s.bet).toFixed(2), miniEvery: Math.round(N / Math.max(1, s.miniSpins)), jackpots: +(100 * s.jpX / s.bet).toFixed(2),
    hitFrequency: +(100 * s.hits / N).toFixed(2), glideEvery: Math.round(N / s.glides),
    freeEvery: Math.round(N / s.frees), spins: N
  };

  if (doBuys) {
    var M = Math.max(20000, Math.floor(N / 40));
    console.log('\nBonus buys (' + M.toLocaleString() + ' each; meters at seed, target RTP shown):');
    C.bonusBuy.forEach(function (b) {
      // Bought features pay on the $1 pay table at every denomination.
      var bctx = { rng: E.mulberry32(SEED + 7), meters: E.newMeters(), payScale: C.denoms[C.denoms.length - 1].payScale }, sum = 0, full = 0;
      for (var k = 0; k < M; k++) {
        bctx.meters = E.newMeters();
        if (b.id === 'FREE') sum += runFree(bctx, null, C.freeSpins.awarded, b.reelSet);
        else { sum += silenceX(bctx); var g = E.runGlide(E.glideFromBuy(bctx, b.startPlanes, b.hudsonBoost), bctx); sum += g.totalX; if (g.full) full++; }
      }
      var ev = sum / M;
      console.log('  ' + (b.name + '                        ').slice(0, 24) + 'EV ' + ev.toFixed(1) + 'x  price ' + b.priceX + 'x  RTP ' + (100 * ev / b.priceX).toFixed(2) + '%' +
        (b.id !== 'FREE' ? '  full board 1 in ' + (full ? (M / full).toFixed(0) : 'inf') : '') +
        '   (price for 95.5%: ' + (ev / 0.955).toFixed(1) + 'x)');
    });
  }
  console.log('\nconfig.rtp = ' + JSON.stringify(out));
}
main();
