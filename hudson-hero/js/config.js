/* =============================================================================
 * HUDSON HERO — config.js
 * -----------------------------------------------------------------------------
 * Every tunable number in the game lives here: symbol weights, pays, plane
 * values, Glide (Hold & Spin) landing odds, jackpots, bonus-buy prices, the
 * length of the cockpit silence before Sully walks on, and responsible-play
 * defaults.
 *
 * After changing any MATH value (weights, pays, odds, jackpots, buy prices),
 * re-run the simulator and copy its RTP figures into `rtp` below:
 *
 *     node hudson-hero/tools/simulate.js 5000000
 *
 * All prize values are in "x total bet" (1 = one total bet). The UI multiplies
 * by the current bet. Credits are integer cents of PLAY MONEY (no cash value).
 *
 * FLIGHT 1549 TIMELINE (used as the story spine; times are EST, 15 Jan 2009,
 * from the NTSB accident report AAR-10/03):
 *   15:24:54  Cleared for takeoff, LaGuardia runway 4     -> base game (takeoff)
 *   15:25     Climb-out over the Bronx                    -> base game (climb)
 *   15:27:11  Bird strike at ~2,800 ft, both engines lose
 *             thrust (Canada geese)                       -> 6+ GEESE: Bird Strike
 *   15:27:23  "My aircraft." / "Your aircraft."           -> WILD = "My Aircraft" yoke
 *   15:27:32  "Mayday, mayday, mayday" radioed to          -> MAYDAY resets Glide respins
 *             LaGuardia departure (CVR)
 *   ~15:28    F/O works the dual-engine-failure checklist -> CHECKLIST tier (Mini)
 *   ~15:28-30 Hudson chosen over Teterboro / LaGuardia    -> HUDSON RIVER modifiers
 *   15:30:41  "Brace for impact."                         -> landing cinematic
 *   15:30:43  Water landing, ~208 s after the strike      -> Glide resolves: ditch
 *   minutes   NY Waterway ferries + responders arrive;
 *             all 155 aboard survive                      -> "155 / 155 SAVED"
 *
 * THE REHEARSAL BEAT (satirical B-story, per the design brief):
 *   The brief draws on Nathan Fielder's "The Rehearsal" S2 and its focus on
 *   cockpit communication: a stretch of silence, then the captain asks his
 *   first officer "Got any ideas?". (In the real CVR transcript that question
 *   comes late in the glide, and Skiles answers "Actually not." The game
 *   stages it right after the bird strike for comic timing; it is a
 *   dramatisation, not a timeline claim.) The pause length is `timing.silence`.
 * ========================================================================== */
(function (root) {
  'use strict';

  var CONFIG = {
    version: '1.0.0',
    title: 'Hudson Hero',

    /* ---------------------------------------------------------------- money
     * Like a casino cabinet: pick a DENOMINATION (what one credit is worth)
     * and a BET in credits. Total bet = credits x denomination.
     * Higher denominations pay more, as on real machines (operators set a
     * higher return on higher-limit games). Each denomination has its own
     * paytable: payScale multiplies the line (ways) pays; feature values,
     * silence pays and jackpots are the same at every denomination. RTP per
     * denomination is measured by tools/simulate.js and shown in help. */
    currency: { symbol: '$', startingCredits: 100000 }, // $1,000.00 play money (cents)
    denoms: [
      { cents: 1,   label: '1¢',  payScale: 0.824, rtp: 88.0 },
      { cents: 2,   label: '2¢',  payScale: 0.856, rtp: 89.5 },
      { cents: 5,   label: '5¢',  payScale: 0.888, rtp: 91.0 },
      { cents: 10,  label: '10¢', payScale: 0.920, rtp: 92.5 },
      { cents: 25,  label: '25¢', payScale: 0.951, rtp: 94.0 },
      { cents: 100, label: '$1',  payScale: 0.985, rtp: 95.6 }
    ],
    defaultDenomIndex: 0,
    creditBets: [50, 100, 150, 250, 500],               // credits per spin (243 ways)
    defaultBetIndex: 1,
    grid: { reels: 5, rows: 3 },                       // 243 ways to win

    /* --------------------------------------------------------------- symbols
     * kind: 'low' | 'high' | 'wild' | 'goose' | 'plane' | 'medal' | 'sully'
     * pays: x total bet PER WAY for 3, 4, 5 of a kind (left to right). */
    symbols: {
      QRH:   { name: 'Checklist (QRH)',      kind: 'low',  pays: [0.24, 0.62, 1.58] },
      WNG:   { name: 'Pilot Wings',          kind: 'low',  pays: [0.24, 0.62, 1.58] },
      ATT:   { name: 'Artificial Horizon',   kind: 'low',  pays: [0.34, 0.79, 1.99] },
      ALT:   { name: 'Altimeter',            kind: 'low',  pays: [0.34, 0.79, 1.99] },
      FER:   { name: 'Ferry Boat',           kind: 'high', pays: [0.54, 1.45, 3.99] },
      VST:   { name: 'Life Vest',            kind: 'high', pays: [0.70, 1.74, 4.78] },
      TWR:   { name: 'LaGuardia Tower',      kind: 'high', pays: [0.97, 2.42, 7.20] },
      CAP:   { name: "Captain's Cap",        kind: 'high', pays: [1.21, 3.58, 11.97] },
      WILD:  { name: '"My Aircraft" Yoke',   kind: 'wild' },
      GOOSE: { name: 'Canada Goose',         kind: 'goose' },
      PLANE: { name: 'Descending Airliner',  kind: 'plane' },
      MEDAL: { name: 'Miracle Medallion',    kind: 'medal' },
      SULLY: { name: 'Captain Collect',      kind: 'sully' },
      // Glide-board-only symbols
      HUDSON:{ name: 'Hudson River',         kind: 'hudson' },
      GOLD:  { name: 'Jackpot Hudson',       kind: 'gold' },
      MAYDAY:{ name: 'Mayday Call',          kind: 'mayday' }
    },

    /* Per-cell weights for each reel. Every visible cell is drawn on its own
     * from its reel's table (a "virtual reel" per position).
     * WILD: reels 2-5. MEDAL: reels 1, 3, 5, at most one per reel.
     * SULLY: reel 5 only. No near-miss weighting is used anywhere. */
    reels: {
      base: [
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6,          GOOSE: 15, PLANE: 7, MEDAL: 6.6 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 4, GOOSE: 15, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 4, GOOSE: 15, PLANE: 7, MEDAL: 6.6 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 4, GOOSE: 15, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 4, GOOSE: 15,           MEDAL: 6.6, SULLY: 1.2 }
      ],
      // Free spins ("Cleared for Takeoff"): more wilds, more geese.
      free: [
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6,          GOOSE: 17, PLANE: 7, MEDAL: 4 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 3, GOOSE: 17, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 3, GOOSE: 17, PLANE: 7, MEDAL: 4 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 3, GOOSE: 17, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 3, GOOSE: 17,           MEDAL: 4, SULLY: 1.2 }
      ],
      // Bought free spins: the same reels with slightly fewer wilds, so the
      // round 25x price returns about 96% (with the 'free' reels it is ~100%).
      freeBuy: [
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6,            GOOSE: 17, PLANE: 7, MEDAL: 4 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 2.92, GOOSE: 17, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 2.92, GOOSE: 17, PLANE: 7, MEDAL: 4 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 2.92, GOOSE: 17, PLANE: 7 },
        { QRH: 16, WNG: 16, ATT: 14, ALT: 14, FER: 10, VST: 9, TWR: 7, CAP: 6, WILD: 2.92, GOOSE: 17,           MEDAL: 4, SULLY: 1.2 }
      ]
    },

    /* Values carried by descending planes (x total bet). `jp` entries show a
     * jackpot label instead of a number. */
    planeValues: {
      base: [
        { v: 1, w: 30 }, { v: 2, w: 24 }, { v: 3, w: 16 }, { v: 4, w: 10 }, { v: 5, w: 8 },
        { v: 8, w: 5 }, { v: 10, w: 3 }, { v: 15, w: 1.5 },
        { jp: 'MINI', w: 1.0 }, { jp: 'MINOR', w: 0.25 }
      ],
      glide: [
        { v: 1, w: 30 }, { v: 2, w: 24 }, { v: 3, w: 16 }, { v: 4, w: 10 }, { v: 5, w: 8 },
        { v: 8, w: 5 }, { v: 10, w: 3 }, { v: 15, w: 1.5 }, { v: 25, w: 0.6 },
        { jp: 'MINI', w: 1.2 }, { jp: 'MINOR', w: 0.35 }, { jp: 'MAXI', w: 0.07 }, { jp: 'MAJOR', w: 0.012 }
      ]
    },
    maxCellX: 250, // cap on any single plane value after doubling

    /* -------------------------------------------------------- the Glide
     * Hold & Spin on the 15-cell board. Each respin, every EMPTY cell rolls
     * once (gold, then hudson, then plane, then MAYDAY). */
    glide: {
      triggerGeese: 6,       // 6+ geese anywhere = Bird Strike
      respins: 3,            // reset to this whenever anything lands
      land: { GOLD: 0.0004, HUDSON: 0.006, PLANE: 0.036, MAYDAY: 0.003 },
      maxMaydayPerRespin: 1,
      // A Hudson River lands as one of three kinds (its colour shows which):
      hudsonEffects: [
        { id: 'DOUBLE',  w: 33 }, // BLUE Hudson: x2 every credit value on the board
        { id: 'UPGRADE', w: 52 }, // SILVER Hudson: spins a wheel; the amount is added to every value
        { id: 'COLLECT', w: 15 }  // GOLD Hudson: collects every value on the board now (they stay)
      ],
      upgradeWheel: [        // Silver Hudson wheel: x bet added to every credit value
        { x: 1, w: 44 }, { x: 2, w: 31 }, { x: 3, w: 12 }, { x: 5, w: 8 }, { x: 10, w: 4 }, { x: 25, w: 1 }
      ],
      goldJackpot: [         // Jackpot Hudson: WIN ALL + one jackpot
        { jp: 'MAXI', w: 72 }, { jp: 'MAJOR', w: 27 }, { jp: 'GRAND', w: 1 }
      ],
      fullBoardJackpot: 'GRAND', // full board = HERO + engines restart, fly-away
      planeContributionX: 0.01   // each newly locked plane adds this to HERO
    },

    /* ----------------------------------------------------------- jackpots
     * seed / value in x total bet. rate = x bet added per paid spin.
     * Meters are bet-relative (each bet level effectively has its own meter). */
    jackpots: {
      GRAND: { name: 'HERO',            label: 'Grand', seed: 4000, rate: 0.0012, progressive: true },
      MAJOR: { name: 'MIRACLE',         label: 'Major', seed: 600,  rate: 0.0015, progressive: true },
      MAXI:  { name: 'SILENCE BROKEN',  label: 'Maxi',  seed: 120,  rate: 0.0020, progressive: true },
      MINOR: { name: 'INPUT RECEIVED',  label: 'Minor', seed: 40,   rate: 0,      progressive: false },
      MINI:  { name: 'CHECKLIST',       label: 'Mini',  seed: 15,   rate: 0,      progressive: false }
    },
    jackpotOrder: ['GRAND', 'MAJOR', 'MAXI', 'MINOR', 'MINI'],

    /* ------------------------------------------------- the silence pays
     * During the 23-second silence every second is a chance to win: each
     * second spins a prize reel that lands on a prize or on SILENCE. About
     * 1 Bird Strike in 3 sees at least one silence pay. x total bet. */
    silencePays: {
      seconds: 23,
      perSecond: 0.018,
      prizes: [{ x: 1, w: 30 }, { x: 2, w: 28 }, { x: 3, w: 16 }, { x: 5, w: 12 }, { x: 10, w: 8 }, { x: 25, w: 4 }, { x: 50, w: 1.5 }, { x: 100, w: 0.5 }]
    },

    /* --------------------------------------- silence meter (free games)
     * Progressive "seconds of silence" meter, kept per bet level. Every paid
     * spin adds about target/meanSpins seconds (+/- jitter); at 0:23 it pays
     * free games and resets. Bonus buys do not add to it. */
    silenceMeter: { target: 23, meanSpins: 950, jitter: 0.6, freeSpins: 8 },

    /* ------------------------------------------------- the flocks
     * In the base game some geese land banded in a colour. 6+ geese of ANY
     * colour is still the Bird Strike. 3+ geese of the SAME colour plays that
     * colour's mini game at once. Otherwise every banded goose flies up to
     * its flock (high centre of the screen, one set of flocks per bet level).
     * A full flock takes off: it pays 1-3 of its mini games (they stack and
     * play one after another) and starts again. No colours in free spins,
     * none on a Bird Strike screen (those geese hit the airliner), and the
     * bonus buys do not feed the flocks.
     * colorChance: chance a base-game goose is banded. size: birds to fill. */
    flock: {
      colorChance: 0.2,
      sameColorTrigger: 3,
      colors: {
        BLUE:   { name: 'Blue Flock',   game: 'FERRY',     w: 55, size: 80, hex: '#3aa0ff' },
        SILVER: { name: 'Silver Flock', game: 'WHEEL',     w: 32, size: 70, hex: '#d4dcea' },
        GOLD:   { name: 'Gold Flock',   game: 'CHECKLIST', w: 13, size: 80, hex: '#ffc83a' }
      },
      order: ['BLUE', 'SILVER', 'GOLD'],
      tipGames: [{ n: 1, w: 70 }, { n: 2, w: 22 }, { n: 3, w: 8 }]
    },

    /* --------------------------------------------------- mini games (x bet)
     * FERRY RUN (blue): ferries race out to the wings. Each step up the
     * ladder carries more passengers; after the first step, each further
     * step succeeds with chance `advance`. Pays the last step reached.
     * RESCUE WHEEL (silver): one spin of a 16-segment wheel.
     * CHECKLIST PICK (gold): 12 face-down checklist cards, three of each
     * jackpot. Pick until three match: that jackpot pays. */
    miniGames: {
      FERRY: { name: 'FERRY RUN', ladder: [1, 2, 3, 5, 8, 12, 18, 25, 40, 75], advance: 0.6 },
      WHEEL: {
        name: 'RESCUE WHEEL',
        segments: [
          { x: 5, w: 16 }, { jp: 'MINI', w: 5 }, { x: 8, w: 12 }, { x: 25, w: 3.5 },
          { x: 4, w: 16 }, { jp: 'MINOR', w: 1.6 }, { x: 10, w: 9 }, { x: 50, w: 0.9 },
          { x: 5, w: 16 }, { x: 15, w: 6 }, { x: 8, w: 12 }, { jp: 'MAXI', w: 0.3 },
          { x: 4, w: 16 }, { x: 20, w: 4 }, { x: 10, w: 9 }, { x: 100, w: 0.2 }
        ]
      },
      CHECKLIST: {
        name: 'CHECKLIST PICK',
        tiers: [{ jp: 'MINI', w: 66 }, { jp: 'MINOR', w: 27 }, { jp: 'MAXI', w: 6.4 }, { jp: 'MAJOR', w: 0.6 }]
      }
    },

    /* ------------------------------------------------------- free spins */
    freeSpins: {
      triggerMedals: 3,      // one on each of reels 1, 3, 5
      awarded: 8,
      retrigger: 5,
      wildMultiplierEach: 2  // each expanded wild reel adds x2 (additive)
    },

    /* -------------------------------------------------------- bonus buy
     * priceX is x total bet. Prices come from simulated feature value / target
     * RTP. Enhanced: starts with more planes, Hudson odds multiplied. */
    bonusBuy: [
      { id: 'FREE',     name: 'Cleared for Takeoff',   desc: '8 free spins with expanding x2 wilds.', reelSet: 'freeBuy', priceX: 25 },
      { id: 'GLIDE',    name: 'Bird Strike',          desc: 'Glide feature with 7 planes locked.', startPlanes: 7, hudsonBoost: 1.05, priceX: 50 },
      { id: 'ENHANCED', name: 'Bird Strike: Enhanced', desc: 'Glide with 8 planes locked and 3.4x Hudson River odds.', startPlanes: 8, hudsonBoost: 3.36, priceX: 100 }
    ],
    // Buy stakes: the bought feature plays at this many times your bet, so
    // at a $1 bet the prices read $25 / $50 / $100, then x2, x3...
    buyStakes: [1, 2, 3, 5, 10],

    /* ------------------------------------------------------------ gamble */
    gamble: { enabledByDefault: true, maxRounds: 5, maxWinX: 250, threshold: 2800 },

    /* ------------------------------------------------------- celebrations
     * Thresholds in x total bet. */
    winTiers: [
      { id: 'big',     min: 15,  label: 'BIG WIN' },
      { id: 'mega',    min: 40,  label: 'MEGA WIN' },
      { id: 'miracle', min: 100, label: 'MIRACLE WIN' }
    ],

    /* ------------------------------------------------------------- timing
     * All in ms. `silence` is the Rehearsal beat between the bird strike and
     * Sully's walk-on: always 23 seconds on the clock. 'rehearsal' holds
     * them in real time; 'compressed' runs the same 23-second clock faster.
     * Every second of it is a roll for a silence pay (silencePays). */
    timing: {
      // Reels: wind-up kick, steady spin, then each reel lands with a bounce.
      // First reel stops at reelSpin, each next one reelStagger later.
      reelSpin: 1500, reelStagger: 300, reelSpeed: 19, turboFactor: 0.45, // reelSpeed: symbols/s
      anticipationExtra: 2400,      // geese / medallion tension on the last reels (drum roll)
      winShow: 1400,                // total win banner; each way then cycles
      wayShow: 850,                 // per winning way when several pay
      birdStrike: 2600,
      silence: { mode: 'rehearsal', realMs: 23000, compressedMs: 7000 }, // always shows 0:23
      sullyWalk: 3600, sullyLineHold: 2600,
      // Feature pacing (a tap does not rush these; Turbo shortens them).
      featureIntro: 2200,           // GLIDE MODE / CLEARED FOR TAKEOFF title cards
      glideRespin: 1300,            // empty cells roll before each respin lands
      glideLandHold: 1000,          // pause after planes / MAYDAY land
      glideEmptyHold: 600,          // pause after a blank respin
      freeSpinGap: 1100,            // pause between free spins
      landingCinema: 8000, flyawayCinema: 9000,
      realityCheckMin: 30
    },

    /* --------------------------------------------------- Sully's lines
     * Delivered calmly. Rotated, never repeated twice in a row. */
    sullyLines: {
      birdStrike: ['Got any ideas?'],   // always this line (the Rehearsal beat)
      bigWin: ['Nice and steady.', 'That’s what training is for.', 'Good work, everyone.', 'Let’s keep it professional.'],
      collect: ['I’ll take those.', 'Collecting.', 'My aircraft.'],
      landing: ['Everyone’s off. Everyone.', 'Checked the cabin twice.', 'Teamwork.'],
      flyaway: ['We have both engines.', 'Climbing. Thanks, Jeff.', 'Well. That’s new.'],
      tease: ['Just checking the instruments.', 'Smooth climb so far.', 'Watch for birds.']
    },

    /* --------------------------------------------- responsible play */
    responsible: {
      autoplayCounts: [10, 25, 50, 100],
      autoplayLossLimitsX: [10, 25, 50, 100],   // autoplay stops after losing this many total bets
      sessionLimitsMin: [0, 30, 60, 120],
      lossLimits: [0, 50, 100, 250, 500]        // in dollars of play money; 0 = off
    },

    /* ------------------------------------------------ simulated RTP
     * From `node tools/simulate.js 10000000` with seeds 77 and 1549
     * (95.29% and 95.84%; the spread is the HERO jackpot tail), averaged,
     * at the $1 denomination (its payScale). Shown in the help screen.
     * Bonus buys: measured at $1 with meters at seed. */
    rtp: {
      total: 95.6, base: 36.9, collect: 7.0, glide: 31.7, free: 9.0, silence: 1.5, meter: 2.7, mini: 6.8,
      jackpots: 12.5, hitFrequency: 26.8, glideEvery: 143, freeEvery: 270, meterEvery: 951, miniEvery: 171,
      fullBoardEvery: 160000, spins: 40000000,
      miniDetail: { BLUE: { every: 231, avg: 4.2 }, SILVER: { every: 401, avg: 9.1 }, GOLD: { every: 1200, avg: 33.5 } },
      buys: { GLIDE: 96.0, ENHANCED: 95.5, FREE: 95.7 }   // 4-8M buys each, $1 pay table (used for buys at every denomination)
    },
    volatility: 'Medium-High'
  };

  if (typeof module === 'object' && module.exports) module.exports = CONFIG;
  else root.HH_CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : this);
