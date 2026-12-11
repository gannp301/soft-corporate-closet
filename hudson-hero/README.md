# Hudson Hero

A casino-style HTML5 slot that tells the story of US Airways Flight 1549 (15 January 2009) through its base game, symbols and features. The B-story is deadpan satire built on the cockpit-communication beat from *The Rehearsal*: after the bird strike the game goes quiet, then a realistic Captain Sullenberger walks across the reels and calmly asks, "Got any ideas?"

Every feature ends with a safe water landing or, on a full board, the engines restarting and the aircraft flying away. All 155 are always saved.

**Play credits only.** Credits have no cash value and cannot be bought or cashed out.

## Run it

**Easiest:** open `hudson-hero/hudson-hero-standalone.html` in any browser. It is one file with everything inside, so you can download it, email it to yourself or put it on your phone and double-click/tap it. Rebuild it after editing with `node hudson-hero/tools/bundle.js`.

Or open `hudson-hero/index.html`, or serve the folder:

```
cd hudson-hero && python3 -m http.server 8000
# http://localhost:8000/            normal play
```

**Test Lab (test only):** Settings → OPEN TEST LAB. One button per outcome, each played on its own: Big / Mega / Miracle win, Captain Collect, Bird Strike from a spin, free spins (trigger, full screen of x8 wilds, retrigger, Bird Strike inside), the Glide (real odds, water landing, each Hudson River (blue, silver, gold), Mayday), the flocks (geese flying up, each mini game from 3 of a colour, a flock taking off with 3 stacked games, the gold flock), the 23 seconds (silence pays, silence meter free games), jackpot planes, each Jackpot Hudson jackpot, the full-board fly-away, and "Everything at once". Base-game tests use fixed screens and Glide tests use a scripted board, all played through the normal presentation code. Nothing is charged or paid: credits, jackpot meters and session stats are restored afterwards. The Bird Strike intro can be short, the full Rehearsal silence, or skipped.

There is no build step and nothing is downloaded: art is inline SVG/Canvas (reel symbols are pre-rendered to bitmaps at load so they paint instantly and move with their reels) and audio is synthesised with Web Audio.

**Keys:** Space or Enter spins. In the base game Space (or a tap) slam-stops the reels and skips win animations. Inside a feature a tap only skips cinematics, count-ups and the silence (when allowed), so respins and free spins always play at their proper pace. Esc closes a dialog, M mutes, I opens the paytable.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell: jackpot meters, stage, controls, responsible-play bar |
| `css/hudson-hero.css` | All styling, animations and responsive rules |
| `js/config.js` | **Every tunable**: weights, pays, Glide odds, jackpots, buy prices, silence timing, Sully's lines, limits |
| `js/engine.js` | Pure math (no DOM). Used by the game and the simulator |
| `js/art.js` | Placeholder art: symbols (plus the bitmap cache used on the reels), Sully walk-on figure, airliner, skyline |
| `js/audio.js` | Placeholder audio, synthesised |
| `js/game.js` | UI, presentation, feature flow, responsible-play tools |
| `tools/simulate.js` | RTP simulator |

## Game summary

| | |
| --- | --- |
| Layout | 5 × 3, 243 ways |
| RTP by denomination | 1¢ 88.0% · 2¢ 89.5% · 5¢ 91.0% · 10¢ 92.5% · 25¢ 94.0% · $1 95.6% |
| RTP at $1 (simulated, 4 × 10M spins) | 95.6% (base ways 36.9, Captain Collect 7.0, Glide 31.7, free spins 9.0, flock mini games 6.8, silence pays 1.5, silence meter 2.7; jackpots are 12.5 of the total). Line pays scale with the denomination's pay table (`denoms[*].payScale`, $1 = 0.985); everything else is fixed. |
| Volatility | Medium-high · hit frequency 26.8% |
| Bird Strike (Glide) | about 1 in 143 spins |
| Free spins | about 1 in 272 spins |
| Flock mini games | a round about every 171 spins (Ferry Run 1 in 231, Rescue Wheel 1 in 401, Checklist Pick 1 in 1,200) |
| Silence meter free games | about 1 in 951 spins (per denomination and bet) |
| Full board (HERO) | about 1 in 160,000 spins |
| Denominations | 1¢, 2¢, 5¢, 10¢, 25¢, $1 |
| Bets | 50, 100, 150, 250 or 500 credits (50¢ at 1¢ up to $500 at $1) |

**Denominations.** As on casino cabinets, the player picks what one credit is worth, then a bet in credits, and higher denominations pay more. Each denomination has its own paytable: `denoms[*].payScale` multiplies the line (ways) pays, while feature values, silence pays and jackpots stay the same multiples of the bet. The simulator measures the line-pay share and prints the payScale each target RTP needs. Pays are whole credits. Bought features always use the $1 pay table, so their RTP is the same at every denomination.

**The 23 seconds.** After every Bird Strike the clock runs 23 seconds of silence, and every second is a chance to win: a small prize reel under the clock spins each second and lands on SILENCE or on a prize (1x to 100x bet, `silencePays`), with the possible prizes listed below it. About 1 Bird Strike in 3 pays something.

**The flocks (mini games).** In the base game about 1 goose in 5 lands banded in blue, silver or gold (`flock`). Every goose still counts toward the 6-goose Bird Strike. Three or more of one colour on screen plays that colour's mini game at once. Otherwise each banded goose lifts off its reel and flies up to its flock at the top centre of the screen, where the V formation grows. No count is shown: the V fills from the back in steps of about five birds, glows from 60% and pulses from 85%, and its leader only joins as it takes off, so the player never knows which goose will tip it. A full flock (80 blue, 70 silver, 80 gold; sizes are not shown in the game) takes off and pays 1 to 3 games of its colour, which stack and play in turn. Each unlock shows the flock filling the sky and Sully's airliner threading through it (the birds scatter), then the Captain walks on: "Got any ideas?". The Bird Strike now shows Flight 1549 climbing into the flock before the impact. Flocks are kept per denomination and bet and saved with the credits. Like a persistent-state cabinet, a bet level's flocks are never found empty: the first time one is played each flock starts part-way, drawn evenly from 0 to size-1 (where a flock sits on average in long play, so the odds are unchanged); free spins, Bird Strike screens and bonus buys do not feed them. The games (`miniGames`, x bet): **Ferry Run** (blue), ten stops out to the wings, each further stop reached with chance 0.6, paying 1x up to 75x; **Rescue Wheel** (silver), one spin of a 16-segment wheel with prizes to 100x and the Mini, Minor and Maxi jackpots; **Checklist Pick** (gold), twelve cards, three of each jackpot, pick until three match (Mini, Minor, Maxi or Major). Every outcome comes from the engine before the reveal.

**Silence meter (progressive free games).** A meter of "seconds of silence" kept for every denomination and bet level. Each paid spin adds a little (`silenceMeter`); at 0:23 it awards 8 free games and resets. Like a must-hit-by progressive it only pays once enough has been played, about every 950 spins on average. Bonus buys do not add to it. The meter is saved with the credits.

### Symbols

| Symbol | Role |
| --- | --- |
| Descending airliner | **Value symbol.** Carries a credit amount or a jackpot label. Locks in the Glide. |
| Hudson River | Glide modifier in three colours. **Blue Hudson**: fires a bolt at each plane and doubles its value. **Silver Hudson**: spins a small upgrade wheel (+1x to +25x the bet) and the landed amount flies onto every plane value. **Gold Hudson**: every plane on the board flies straight to the win meter and is paid at once (Collect All); the planes stay and still pay at the end |
| Jackpot Hudson (ruby) | **Win All**: pays every value on the board at once, plus a SILENCE BROKEN, MIRACLE or (rarely) HERO jackpot |
| "My Aircraft" yoke | Wild, reels 2–5. Expands with x2 in free spins |
| Canada goose | 6 or more trigger the **Bird Strike** |
| Miracle Medallion | Reels 1, 3 and 5: **Cleared for Takeoff** free spins |
| Captain (Sully) | Reel 5: **Captain Collect** gathers every plane value on screen (the Monopoly-Man role) |
| Mayday call | Glide only: resets respins, does not lock |
| Cap, tower, life vest, ferry | High pays |
| Altimeter, artificial horizon, wings, checklist | Low pays |

### Jackpots

HERO (Grand, progressive) · MIRACLE (Major, progressive) · SILENCE BROKEN (Maxi, progressive) · INPUT RECEIVED (Minor) · CHECKLIST (Mini). Meters are bet-relative, so each bet level effectively has its own meter.

### How the story maps to the game

| Flight 1549 (NTSB AAR-10/03) | In the game |
| --- | --- |
| 15:24:54 cleared for takeoff, LaGuardia | Base game. The altitude readout climbs with each spin |
| 15:27:11 geese strike both engines at about 2,800 ft | 6+ geese: flock, impact, ECAM "ENG 1 FAIL / ENG 2 FAIL" |
| "My aircraft." / "Your aircraft." | The wild |
| 15:27:32 "Mayday, mayday, mayday" radio call | MAYDAY resets Glide respins |
| F/O Skiles runs the dual-engine-failure checklist | CHECKLIST jackpot |
| Hudson chosen over LaGuardia and Teterboro | Hudson River modifiers |
| 15:30:41 "Brace for impact" | Shown before the landing cinematic |
| 15:30:43 water landing, about 208 s after the strike | Glide ends: water landing |
| Ferries and responders; 155 of 155 survive | Rescue boats, "155 / 155 SAVED" |
| (fiction) | Full board: engines restart, fly-away, HERO |

## The Rehearsal beat (and its guardrails)

- **The silence.** After the impact, the game holds cockpit ambience and a running clock for exactly **23 seconds** (`config.timing.silence`), with a row of 23 lights, one per second; any second can pay. The default "Rehearsal" mode holds them in real time. Settings offer a compressed version (the same 23-second clock in about 7 s) and can stop the silence from being skipped; skipping races the clock but still shows and pays every second.
- **The walk-on.** Sully walks across the reels at a measured pace (not sped up by turbo), stops, looks up at the birds, turns to the player with a small shrug and asks "Got any ideas?". That line starts the Glide. He walks in profile (jointed hips, knees, ankles, shoulders and elbows, stride matched to his pace so the feet don't skate) and turns to face the player when he stops. The spotlight and halo are kept for Captain Collect. He walks off before the Glide board builds, so nothing pauses mid-walk.
- **Never over the words.** When Sully comes out after a win, free games or a mini game, the game measures the text on screen and stands him on the wider free side, a little smaller if needed; if there is no room he stands behind the text.
- **Smooth on tablets.** Each reel's whole spin (wind-up kick, steady spin, landing overshoot and settle, and the fast landing on a skip) is planned when Spin is pressed and played as one Web Animation on the compositor, so the reels keep gliding even if the page is busy; a light loop only fires the stop sounds. The flock panels bob as one layer each and their wings rest while the reels move, and the anticipation glow and hot silence meter pulse by opacity instead of repainting. Sully moves on the GPU (transform, not left), the wheels rotate as layers, idle glows and ripples animate only opacity and transform, and on iPhone/iPad every sound is encoded ahead of time and each `<audio>` element is reused for the same cue, so win tallies don't stall when coins ring.
- **Accuracy note, also in the help screen.** In the real cockpit voice recording the captain asks "Got any ideas?" late in the glide, and First Officer Skiles answers "Actually not." The game moves the question for timing. It does not claim the real crew sat in silence for that long.
- **Tone.** The humour comes from timing and from a slot machine rehearsing the moment over and over (the HUD counts "REHEARSAL 1, 2, 3…"). Sully is never the butt of the joke. His lines are calm and professional. The fly-away is the only fiction, and its subtitle says so.

## Tuning

Edit `js/config.js`, then re-measure:

```
node hudson-hero/tools/simulate.js 10000000 77
```

The simulator plays the real engine with a seeded RNG and live progressive meters. It prints RTP by source, feature frequencies, max win and the value of each bonus buy, along with the buy price that would give 95.5%. Copy its figures into `config.rtp` (the help screen shows them). HERO is a heavy tail, so use at least 10M spins and two seeds.

| To change | Edit |
| --- | --- |
| How often the Bird Strike hits | `reels.base[*].GOOSE` |
| Glide length and generosity | `glide.land`, `glide.respins` |
| How often the board fills | `glide.land.PLANE` (very sensitive) |
| Hudson effects | `glide.hudsonEffects`, `upgradeWheel`, `maxCellX` |
| Jackpot sizes and growth | `jackpots` |
| Length of the silence | `timing.silence` (the clock always shows 23 s) |
| Silence pays | `silencePays` |
| Silence meter | `silenceMeter` |
| Banded geese, flock sizes, games per take-off | `flock` |
| Mini game prizes | `miniGames` |
| Denominations and their paytables | `denoms`, `creditBets` |
| Reel speed and feel | `timing.reelSpin`, `reelStagger`, `reelSpeed`, `anticipationExtra` |
| Sully's walk and lines | `timing.sullyWalk`, `timing.sullyLineHold`, `sullyLines` |
| Buy prices and stakes | `bonusBuy[*].priceX` (25x / 50x / 100x bet), `buyStakes` (1x, 2x, 3x, 5x, 10x) |

There is no near-miss weighting. Reel "tension" only shows when the real result already has 4+ geese and 6 is still possible.

## Screen layout

- **Bottom toolbar**: the SPIN button sits in the exact centre of the screen at every size; bank (denomination, credit, bet) on the left, win, AUTO/TURBO and BUY on the right, and the info/settings/sound buttons in the right corner. Phones use a three-row cabinet with SPIN centred between them.
- **Flight path**: TAKEOFF → CLIMB → BIRD STRIKE → GLIDE → HUDSON as an illustrated route with an icon per phase; passed phases turn blue, the current one glows (red for the strike). When space is short it shows the icons plus the current phase name.
- **Flocks**: each panel shows a sky with the whole V formation drawn faintly; birds light up as they arrive, with a color badge and a count.
- **How to win**: a small rotating card box in the corner beside the reels (arrows to browse, PAYTABLE opens the full rules). On narrow screens it becomes a one-line tip under the meter (tap for the next tip), and on the smallest phones it is hidden to keep the reels big. The tip line has a fixed height (one or two lines of text), so changing tips never moves the reels.
- **Phone on its side**: the flocks move into a column right of the reels (sized to that column) and the flight path and How to win go to the left, so the reels stay as large as possible.
- **Title cards** (CLEARED FOR TAKEOFF, GLIDE MODE, BRACE FOR IMPACT, flock take-offs): a full-width band with glowing edges behind outlined lettering, sized to fit on one line; Cleared for Takeoff adds chasing runway lights and a jet climbing out across the band.

## Feature presentation

- **Suspense**: when a feature can still be won on the last reel(s) (two medallions on reels 1 and 3, or 4+ geese), the finished reels dim, the remaining reel burns gold and spins longer, the cabinet trembles, a snare roll builds over a timpani rumble, and a sign says how many more are needed. A win lands with a drum hit, cymbal and brass stab; a miss deflates. Anticipation only ever follows the real result (no fake near misses).
- **Feature symbols** (medallions, the Captain, planes with values, wilds, banded geese) land with a jump, a ring of light and their own sound; medallions rise in pitch 1-2-3.
- **Feature won**: the symbols that won it blaze and jump while the rest sinks, the screen shakes, and the feature's name is stamped on screen (FREE SPINS!, BIRD STRIKE!, 3 GOLD GEESE!). Free-spin multipliers are stamped too.
- **Captain Collect**: a full-screen cut-in (a gold-edged band slams across with the Captain's portrait, light rays and speed lines), then the board darkens except the Captain's symbol (gold halo) and the planes. The Captain walks on in a spotlight with a turning halo, standing beside the reels when there is room (on phones, in front of the reel with the fewest planes). Each plane takes off from its cell as a small jet carrying its value and flies to him; he flashes as he catches it while a running total counts up at the top. For the total he raises an arm, the drums hit and the coins pour into the WIN meter. Only Captain Collect gets the spotlight; the Bird Strike and flock walk-ons are plain.
- **Glide drops**: every Hudson River, Jackpot Hudson and jackpot plane lands with a hit and a line saying what it is and what it will do. Each Hudson colour has its own tile and its own short animation: blue fires a bolt at each plane in turn (nearest first) and each value doubles as it is hit; silver opens a mini wheel over the board, spins it with ticks and a riser, and the landed amount flies as a chip onto each plane; gold sends every plane flying to the win meter, which counts up as each one lands. Jackpot Hudson (Win All) collects each value on the board into a counter on the river, stamps the total, then brings in its jackpot from the meter. Blue and silver finish with the board total before and after. MAYDAY is stamped with "respins reset to 3". The last respin, or a board one or two spots from full, gets a drum roll and slower stops.
- **Buy feature**: pick a stake (1x, 2x, 3x, 5x or 10x your bet), then a feature: Cleared for Takeoff 25x, Bird Strike 50x, Enhanced 100x the bet, so a $1 bet reads $25 / $50 / $100. The feature plays at the stake and every prize scales with it. RTP (simulated over 4-8M buys each): 95.7% / 96.0% / 95.5%, the same at every denomination because bought features always pay on the $1 pay table. The bought free spins use their own reel set with slightly fewer wilds (`reels.freeBuy`), and the Glide buys use their own Hudson River odds (`hudsonBoost`), so the round prices stay fair.

- **Mini games**: each opens with its own intro (the emblem bursts in over turning rays, with the name, one line on how it plays and the top prize). **Ferry Run** is a river map: the ferry leaves the pier and runs buoy to buoy toward the aircraft on the water while a passengers-saved counter climbs; each push-off revs the engine (with a heartbeat on the last four stops), and when it is full it stalls short of the next buoy, sounds its horn, shows FERRY FULL and turns back. Wide panels get one long run; a phone held upright gets a two-row route. **Rescue Wheel** is a life ring with chasing lights, a pointer that flicks on every peg, a wind-up, a drum roll and a long slow finish, and the winning segment lights up. **Checklist Pick** deals twelve cards that turn over in 3D; once any jackpot has two, every card lifts and trembles before it turns and the pair glows.
- **Glide respins**: each respin starts with a big countdown numeral, a radar sweep crosses the board while it spins, and one position (two on a tense respin), picked at random whether it lands or not, is held back to stop last: it glows, slows and builds with a riser. When nothing lands there a plane goes around across it. Landed values pop up, and the collect at the end climbs a semitone per value before the total slams in. None of this changes the odds.
- **Captain's visits**: now and then on a quiet base-game spin the cabin chime sounds and Sully strolls in from either side, waves and says a line, then leaves.
- **Smooth spins**: symbol bitmaps are kept as short blob: URLs, and reel strips are built from parsed cell templates with the next spin's filler cells made in idle time, so pressing Spin no longer stalls the page for ~100 ms.
- **Autoplay tally**: autoplay plays like its own round. A scoreboard (corner card on desktop, in place of the tip line on phones, in place of How to win on a phone on its side) shows spins played, a progress bar, the running total won (coins fly in from the WIN meter after each win), the best win and features hit. When autoplay ends, for any reason, a results card counts up the total won and shows spins, total bet, best win, features, net and why it stopped. Tap or spin to dismiss.

## Responsible play (built in)

- A permanent bar showing "Play responsibly", session time, net result and RTP
- Reality checks every 15/30/60 minutes with a session summary and a 5-minute break option
- Session time and loss limits. When a limit is reached, play pauses and a new session is only allowed after a 1-minute cool-down
- Autoplay requires a loss limit. Features and mini games play out and autoplay carries on ("Stop after a feature" is an option, off by default), plus an optional single-win stop
- The gamble is optional, fair (50/50) and capped. It can be turned off
- RTP, volatility and frequencies are in the help screen, along with helpline pointers (1-800-GAMBLER, BeGambleAware)

## Art pipeline

Everything in `js/art.js` is marked `[ART PLACEHOLDER]`. Swap a placeholder by returning an `<img>`, `<video>` or `<canvas>` for the rendered asset at the same square size.

**Current look: illustrated.** A middle ground between flat placeholders and bold cartoon: semi-realistic objects with soft shading and thin ink lines, set on jewel-tone panels (sapphire for low symbols, crimson for high, violet wild) inside bevelled gold or silver frames, with engraved gold lettering on dark plaques. Instruments are drawn like the real ones (black-faced altimeter, artificial horizon (attitude ball), an A320 side-stick for the wild, a pilot headset keying the Mayday call). Sully, the goose and the airliner use natural proportions. Final art can push this further toward stylised 3D or the photoreal-but-heightened look in the original brief; the reference notes below apply either way. Whatever the style, Sully stays dignified and kind: no caricature, no mugging.

**Captain Sullenberger (walk-on, Collect symbol, dialogue bust)**
- Reference: 2009 news and press photography and video (the post-landing press appearances, the 2009 inauguration and Super Bowl appearances), plus modern interviews for the dignified older look.
- Build a 3D likeness with a 2009 captain's uniform: navy jacket, four gold sleeve stripes, wings, white shirt and dark tie. White hair, white moustache, calm eyes.
- Motion-capture walk: unhurried, upright, measured. Keep the action to one stop, a head turn toward the right-hand seat, and a short line with a slight nod. No mugging, no comic takes, no exaggerated proportions.
- Deliverables: walk cycle (side, 3/4), stop-and-turn, idle, nod, salute (fly-away), plus a COLLECT pose for reel 5 and a portrait bust.

**Aircraft**
- A320-200 reference (N106US), using the museum airframe and NTSB photographs for geometry. Remove the airline livery or use a fictional one.
- Value symbol: nose-down glide, engines dark, subtle rim light. Fly-away: engines relit, heat shimmer and contrail.

**Bird strike**
- Canada goose flock reference (field guides and footage). Feathers as a particle system. One impact flash, no gore.
- ECAM-style cockpit text for ENG 1 / ENG 2 FAIL, styled after the Airbus cockpit without copying proprietary screens.

**Hudson River and rescue**
- River-level views toward midtown Manhattan from the Weehawken / W. 48th St area, on a cold, clear mid-afternoon in January.
- Ferries: generic commuter catamarans with no operator branding unless licensed. Passengers on the wings and slide-rafts, in life vests and coats.
- Jackpot Hudson: the same plate, graded to a deep ruby sunset with rising light particles.

**Cinematics**
- Landing (about 8 s): glide over the river corridor, flare, a long spray plume, settle, ferries converge, passengers on the wings, "155 / 155 SAVED". Hold on the calm aftermath, not the impact.
- Fly-away (about 9 s): skim the water, engines spool, climb past the skyline at golden hour, restrained fireworks, Sully's calm acknowledgement. Subtitle: "this part didn't happen; everything else did."

## Audio

Every cue in `js/audio.js` is synthesised and named for the final recording it stands in for. Cues are rendered once at load and normalised. On iPhone/iPad they play through `<audio>` elements fed WAV data: URIs (in Safari these ignore the silent switch; data: URIs also play in sandboxed in-app viewers that refuse blob: media); elsewhere through Web Audio. Settings → SOUND SETUP plays the jingle through each method in turn, keeps the one the player hears, and if neither is heard shows iPhone fixes (silent mode, open in Safari rather than an app's file viewer) plus diagnostics and the last playback errors. The two background loops (engine hum, cockpit/wind ambience) always play through Web Audio when it is running, because its buffer loops are sample-accurate while `<audio loop>` leaves a gap at each restart; each loop is rendered with its tail crossfaded into its head (engine 6 s, ambience 8 s, whole-cycle lengths) so the seam is inaudible, and on iPhone a silent looping `<audio>` element keeps Web Audio playing with the silent switch on. Ambience plays under the silence and, more quietly, under the Glide respins. Sound effects are built to sound like flight, not arcade lasers (no square-wave tones): goose honks through vocal formants, cabin "ding-dong" chimes and bell tones for wins and coins, air whooshes for spins and fly-bys, mechanical clunks for reel stops and locks, a low ferry horn, and radio squelch for MAYDAY. The mix keeps the music forward and the river/wind ambience well back. To use recordings, replace each cue with a sample: CFM56 engine run-up, spool-down and relight; bird-strike thumps and compressor stalls; Airbus master caution; cabin chime; cockpit wind and avionics hum (the silence); water impact and spray; ferry horns. **Music** (Settings → Music turns it off) is composed note by note in `js/audio.js` and synthesised the same way: a calm, hopeful climb-out bed for the base game (120 BPM, C major), an upbeat "Cleared for Takeoff" loop for free spins (128 BPM, drums and a lead hook), a tense minor-key pulse for the Glide (100 BPM, low string ostinato with the clock ticking), a triumphant brass loop for Big/Mega/Miracle count-ups (140 BPM) and a short hopeful landing theme as the ferries arrive. The music stops dead at the bird strike, so the 23 seconds stay silent. Each loop is rendered once plus a tail that is added back onto its start, so it loops with no seam; beds crossfade as the game moves between them. Final music could be restrained orchestral in the same places. When the page is hidden (screen locked, another app or tab) or closed, every sound stops: Web Audio is suspended and the `<audio>` elements, iPhone keep-alive included, are paused; the lock-screen play button does not restart them, and the music picks up again on return. Sully's lines are subtitled. Browser text-to-speech can read them (off by default); final VO should be a respectful sound-alike read, or licensed.

## Rights and licensing

This build is a playable prototype for internal testing with play credits. Before any commercial or public release:
- Using Captain Sullenberger's name, likeness or voice commercially needs his permission (right of publicity). The same applies to any other real crew member named in the game.
- Airline names, liveries and logos (US Airways, now American Airlines), Airbus trade dress and ferry operator branding need licences, or must be removed. The placeholders already avoid them.
- The Rehearsal is referenced only as a theme. No footage, audio, characters or dialogue from the show are used.
- Real-money deployment would need jurisdiction-specific certification of the RNG, RTP and responsible-gambling features.
