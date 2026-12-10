#!/usr/bin/env node
/* =============================================================================
 * HUDSON HERO — RTP simulator
 *   node hudson-hero/tools/simulate.js [spins=2000000] [seed=1549] [--buys]
 *
 * Plays the real engine (js/engine.js) with a seeded RNG and reports RTP by
 * source, feature frequencies and bonus-buy values. Jackpot meters run live:
 * they grow from contributions and pay at their current value.
 * ========================================================================== */
'use strict';
var path = require('path');
var E = require(path.join(__dirname, '..', 'js', 'engine.js'));
var C = E.CONFIG;

var args = process.argv.slice(2);
var N = parseInt(args.find(function (a) { return /^\d+$/.test(a); }) || '2000000', 10);
var seedArg = args.filter(function (a) { return /^\d+$/.test(a); })[1];
var SEED = seedArg ? parseInt(seedArg, 10) : 1549;
var doBuys = args.indexOf('--buys') >= 0 || true;

function runFree(ctx, stats, count) {
  var total = 0, left = count, played = 0;
  while (left > 0 && played < 200) {
    left--; played++;
    var r = E.spin(ctx, { free: true });
    total += r.totalX;
    if (stats) { stats.fsWays += r.waysX; stats.fsCollect += r.collect ? r.collect.totalX : 0; }
    if (r.freeTrigger) left += C.freeSpins.retrigger;
    if (r.glideTrigger) {
      var g = E.runGlide(E.glideFromSpin(r, ctx), ctx);
      total += g.totalX;
      if (stats) { stats.fsGlides++; stats.fsGlideX += g.totalX; tallyGlide(stats, g); }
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
  var ctx = { rng: E.mulberry32(SEED), meters: E.newMeters() };
  var s = {
    bet: 0, ways: 0, collect: 0, glideX: 0, freeX: 0,
    hits: 0, glides: 0, frees: 0, collects: 0, fullBoards: 0, jp: {}, jpX: 0, winAllX: 0,
    fsWays: 0, fsCollect: 0, fsGlides: 0, fsGlideX: 0, maxWin: 0, big: 0
  };
  var t0 = Date.now();
  for (var i = 0; i < N; i++) {
    s.bet += 1;
    E.contribute(ctx.meters, 1);
    var r = E.spin(ctx, {});
    var win = r.totalX;
    s.ways += r.waysX;
    if (r.collect) { s.collect += r.collect.totalX; s.collects++; }
    if (r.glideTrigger) {
      var g = E.runGlide(E.glideFromSpin(r, ctx), ctx);
      s.glides++; s.glideX += g.totalX; win += g.totalX; tallyGlide(s, g);
    }
    if (r.freeTrigger) {
      var f = runFree(ctx, s, C.freeSpins.awarded);
      s.frees++; s.freeX += f; win += f;
    }
    if (win > 0) s.hits++;
    if (win >= 15) s.big++;
    if (win > s.maxWin) s.maxWin = win;
  }
  var dt = (Date.now() - t0) / 1000;
  var total = s.ways + s.collect + s.glideX + s.freeX;
  function pct(x) { return (100 * x / s.bet).toFixed(2) + '%'; }
  console.log('Hudson Hero RTP simulation: ' + N.toLocaleString() + ' paid spins, seed ' + SEED + ', ' + dt.toFixed(1) + 's');
  console.log('  TOTAL RTP          ' + pct(total));
  console.log('    base ways        ' + pct(s.ways));
  console.log('    Captain Collect  ' + pct(s.collect) + '   (1 in ' + (N / s.collects).toFixed(1) + ' spins)');
  console.log('    Glide (bird str.)' + pct(s.glideX) + '   (1 in ' + (N / s.glides).toFixed(1) + ' spins, avg ' + (s.glideX / s.glides).toFixed(1) + 'x)');
  console.log('    Free spins       ' + pct(s.freeX) + '   (1 in ' + (N / s.frees).toFixed(1) + ' spins, avg ' + (s.freeX / s.frees).toFixed(1) + 'x; glides inside: ' + s.fsGlides + ')');
  console.log('    of which jackpots' + pct(s.jpX) + '   win-all ' + pct(s.winAllX));
  console.log('  hit frequency      ' + (100 * s.hits / N).toFixed(2) + '%');
  console.log('  wins >= 15x        1 in ' + (N / s.big).toFixed(0));
  console.log('  full boards (HERO) ' + s.fullBoards + ' (1 in ' + (s.fullBoards ? (N / s.fullBoards).toFixed(0) : 'inf') + ' spins)');
  console.log('  jackpots           ' + JSON.stringify(s.jp));
  console.log('  max win            ' + s.maxWin.toFixed(1) + 'x');

  var out = {
    total: +(100 * total / s.bet).toFixed(2), base: +(100 * s.ways / s.bet).toFixed(2),
    collect: +(100 * s.collect / s.bet).toFixed(2), glide: +(100 * s.glideX / s.bet).toFixed(2),
    free: +(100 * s.freeX / s.bet).toFixed(2), jackpots: +(100 * s.jpX / s.bet).toFixed(2),
    hitFrequency: +(100 * s.hits / N).toFixed(2), glideEvery: Math.round(N / s.glides),
    freeEvery: Math.round(N / s.frees), spins: N
  };

  if (doBuys) {
    var M = Math.max(20000, Math.floor(N / 40));
    console.log('\nBonus buys (' + M.toLocaleString() + ' each; meters at seed, target RTP shown):');
    C.bonusBuy.forEach(function (b) {
      var bctx = { rng: E.mulberry32(SEED + 7), meters: E.newMeters() }, sum = 0, full = 0;
      for (var k = 0; k < M; k++) {
        bctx.meters = E.newMeters();
        if (b.id === 'FREE') sum += runFree(bctx, null, C.freeSpins.awarded);
        else { var g = E.runGlide(E.glideFromBuy(bctx, b.startPlanes, b.hudsonBoost), bctx); sum += g.totalX; if (g.full) full++; }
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
