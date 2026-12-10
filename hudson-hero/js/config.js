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
 *   ~15:27    Captain starts the APU (key decision)       -> APU resets Glide respins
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

    /* ---------------------------------------------------------------- money */
    currency: { symbol: '$', startingCredits: 100000 }, // $1,000.00 play money
    bets: [40, 80, 120, 200, 400, 800, 1200, 2000],     // total bet, in cents
    defaultBetIndex: 2,
    grid: { reels: 5, rows: 3 },                       // 243 ways to win

    /* --------------------------------------------------------------- symbols
     * kind: 'low' | 'high' | 'wild' | 'goose' | 'plane' | 'medal' | 'sully'
     * pays: x total bet PER WAY for 3, 4, 5 of a kind (left to right). */
    symbols: {
      QRH:   { name: 'Checklist (QRH)',      kind: 'low',  pays: [0.30, 0.75, 1.90] },
      WNG:   { name: 'Pilot Wings',          kind: 'low',  pays: [0.30, 0.75, 1.90] },
      ATT:   { name: 'Attitude Indicator',   kind: 'low',  pays: [0.40, 0.95, 2.40] },
      ALT:   { name: 'Altimeter',            kind: 'low',  pays: [0.40, 0.95, 2.40] },
      FER:   { name: 'Ferry Boat',           kind: 'high', pays: [0.65, 1.75, 4.80] },
      VST:   { name: 'Life Vest',            kind: 'high', pays: [0.85, 2.10, 5.75] },
      TWR:   { name: 'LaGuardia Tower',      kind: 'high', pays: [1.15, 2.90, 8.65] },
      CAP:   { name: "Captain's Cap",        kind: 'high', pays: [1.45, 4.30, 14.40] },
      WILD:  { name: '"My Aircraft" Yoke',   kind: 'wild' },
      GOOSE: { name: 'Canada Goose',         kind: 'goose' },
      PLANE: { name: 'Descending Airliner',  kind: 'plane' },
      MEDAL: { name: 'Miracle Medallion',    kind: 'medal' },
      SULLY: { name: 'Captain Collect',      kind: 'sully' },
      // Glide-board-only symbols
      HUDSON:{ name: 'Hudson River',         kind: 'hudson' },
      GOLD:  { name: 'Golden Hudson',        kind: 'gold' },
      APU:   { name: 'APU Start',            kind: 'apu' }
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
    // Huff-n-Puff-style upgrade ladder used by the Hudson "Upgrade" effect.
    upgradeLadder: [1, 2, 3, 4, 5, 8, 10, 15, 25, 50, 100],
    maxCellX: 250, // cap on any single plane value after doubling

    /* -------------------------------------------------------- the Glide
     * Hold & Spin on the 15-cell board. Each respin, every EMPTY cell rolls
     * once (gold, then hudson, then plane, then APU). */
    glide: {
      triggerGeese: 6,       // 6+ geese anywhere = Bird Strike
      respins: 3,            // reset to this whenever anything lands
      land: { GOLD: 0.0004, HUDSON: 0.006, PLANE: 0.038, APU: 0.003 },
      maxApuPerRespin: 1,
      hudsonEffects: [       // Hudson River lands -> one effect
        { id: 'DOUBLE',  w: 45 }, // x2 every credit value on the board
        { id: 'UPGRADE', w: 35 }, // every value climbs one rung of the ladder
        { id: 'ADD',     w: 20 }  // Add & Double: this cell = sum of all values
      ],
      goldJackpot: [         // Golden Hudson: WIN ALL + one jackpot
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
      { id: 'GLIDE',    name: 'Bird Strike',          desc: 'Glide feature with 6 planes locked.', startPlanes: 6, hudsonBoost: 1, priceX: 47 },
      { id: 'ENHANCED', name: 'Bird Strike: Enhanced', desc: 'Glide with 8 planes locked and 3x Hudson River odds.', startPlanes: 8, hudsonBoost: 3, priceX: 94 },
      { id: 'FREE',     name: 'Cleared for Takeoff',   desc: '8 free spins with expanding x2 wilds.', priceX: 30 }
    ],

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
     * Sully's walk-on. 'rehearsal' draws 23-28 s of real time; 'compressed'
     * plays a short version with the same cockpit clock. */
    timing: {
      reelSpin: 520, reelStagger: 150, turboFactor: 0.45,
      anticipationExtra: 900,       // geese tension on the last reels
      winShow: 1400,
      birdStrike: 2600,
      silence: { mode: 'rehearsal', minMs: 23000, maxMs: 28000, compressedMs: 5000 },
      sullyWalk: 3600, sullyLineHold: 2600,
      // Feature pacing (a tap does not rush these; Turbo shortens them).
      featureIntro: 2200,           // GLIDE MODE / CLEARED FOR TAKEOFF title cards
      glideRespin: 1300,            // empty cells roll before each respin lands
      glideLandHold: 1000,          // pause after planes / APU land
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
     * (95.19% and 95.65%; the spread is the HERO jackpot tail). Shown in the
     * help screen. Bonus buys: measured with meters at seed. */
    rtp: {
      total: 95.4, base: 45.1, collect: 6.9, glide: 32.3, free: 11.1, jackpots: 10.0,
      hitFrequency: 26.3, glideEvery: 142, freeEvery: 273, fullBoardEvery: 125000, spins: 20000000,
      buys: { GLIDE: 95.9, ENHANCED: 95.0, FREE: 96.6 }
    },
    volatility: 'Medium-High'
  };

  if (typeof module === 'object' && module.exports) module.exports = CONFIG;
  else root.HH_CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : this);
