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

**Test Lab (test only):** Settings → OPEN TEST LAB. One button per outcome, each played on its own: Big / Mega / Miracle win, Captain Collect, Bird Strike from a spin, free spins (trigger, full screen of x8 wilds, retrigger, Bird Strike inside), the Glide (real odds, water landing, each Hudson River effect, APU), jackpot planes, each Golden Hudson jackpot, the full-board fly-away, and "Everything at once". Base-game tests use fixed screens and Glide tests use a scripted board, all played through the normal presentation code. Nothing is charged or paid: credits, jackpot meters and session stats are restored afterwards. The Bird Strike intro can be short, the full Rehearsal silence, or skipped.

There is no build step and nothing is downloaded: art is inline SVG/Canvas and audio is synthesised with Web Audio.

**Keys:** Space or Enter spins. In the base game Space (or a tap) slam-stops the reels and skips win animations. Inside a feature a tap only skips cinematics, count-ups and the silence (when allowed), so respins and free spins always play at their proper pace. Esc closes a dialog, M mutes, I opens the paytable.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell: jackpot meters, stage, controls, responsible-play bar |
| `css/hudson-hero.css` | All styling, animations and responsive rules |
| `js/config.js` | **Every tunable**: weights, pays, Glide odds, jackpots, buy prices, silence timing, Sully's lines, limits |
| `js/engine.js` | Pure math (no DOM). Used by the game and the simulator |
| `js/art.js` | Placeholder art: symbols, Sully walk-on figure, airliner, skyline |
| `js/audio.js` | Placeholder audio, synthesised |
| `js/game.js` | UI, presentation, feature flow, responsible-play tools |
| `tools/simulate.js` | RTP simulator |

## Game summary

| | |
| --- | --- |
| Layout | 5 × 3, 243 ways |
| RTP (simulated, 20M spins) | 95.4% (base ways 45.1, Captain Collect 6.9, Glide 32.3, free spins 11.1; jackpots are 10.0 of the total) |
| Volatility | Medium-high · hit frequency 26.3% |
| Bird Strike (Glide) | about 1 in 142 spins |
| Free spins | about 1 in 273 spins |
| Full board (HERO) | about 1 in 125,000 spins |
| Bets | $0.40 to $20.00 |

### Symbols

| Symbol | Role |
| --- | --- |
| Descending airliner | **Value symbol.** Carries a credit amount or a jackpot label. Locks in the Glide. |
| Hudson River | Glide modifier: **x2** all values, **Upgrade** all values one step, or **Add & Double** (takes the sum of the board) |
| Golden Hudson | **Win All**: pays every value on the board at once, plus a SILENCE BROKEN, MIRACLE or (rarely) HERO jackpot |
| "My Aircraft" yoke | Wild, reels 2–5. Expands with x2 in free spins |
| Canada goose | 6 or more trigger the **Bird Strike** |
| Miracle Medallion | Reels 1, 3 and 5: **Cleared for Takeoff** free spins |
| Captain (Sully) | Reel 5: **Captain Collect** gathers every plane value on screen (the Monopoly-Man role) |
| APU | Glide only: resets respins, does not lock |
| Cap, tower, life vest, ferry | High pays |
| Altimeter, attitude, wings, checklist | Low pays |

### Jackpots

HERO (Grand, progressive) · MIRACLE (Major, progressive) · SILENCE BROKEN (Maxi, progressive) · INPUT RECEIVED (Minor) · CHECKLIST (Mini). Meters are bet-relative, so each bet level effectively has its own meter.

### How the story maps to the game

| Flight 1549 (NTSB AAR-10/03) | In the game |
| --- | --- |
| 15:24:54 cleared for takeoff, LaGuardia | Base game. The altitude readout climbs with each spin |
| 15:27:11 geese strike both engines at about 2,800 ft | 6+ geese: flock, impact, ECAM "ENG 1 FAIL / ENG 2 FAIL" |
| "My aircraft." / "Your aircraft." | The wild |
| Captain starts the APU | APU resets Glide respins |
| F/O Skiles runs the dual-engine-failure checklist | CHECKLIST jackpot |
| Hudson chosen over LaGuardia and Teterboro | Hudson River modifiers |
| 15:30:41 "Brace for impact" | Shown before the landing cinematic |
| 15:30:43 water landing, about 208 s after the strike | Glide ends: water landing |
| Ferries and responders; 155 of 155 survive | Rescue boats, "155 / 155 SAVED" |
| (fiction) | Full board: engines restart, fly-away, HERO |

## The Rehearsal beat (and its guardrails)

- **The silence.** After the impact, the game holds cockpit ambience and a running clock. The default "Rehearsal" mode holds **23–28 seconds of real time** (`config.timing.silence`). Settings offer a compressed ~5 s version and can stop the silence from being skipped.
- **The walk-on.** Sully walks across the reels at a measured pace (not sped up by turbo), stops, turns toward the first officer's seat and the player, and delivers one of "Got any ideas?", "You got any plans?" or "Do you have any thoughts?". That line starts the Glide.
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
| Hudson effects | `glide.hudsonEffects`, `upgradeLadder`, `maxCellX` |
| Jackpot sizes and growth | `jackpots` |
| Length of the silence | `timing.silence` |
| Sully's walk and lines | `timing.sullyWalk`, `timing.sullyLineHold`, `sullyLines` |
| Buy prices | `bonusBuy[*].priceX` |

There is no near-miss weighting. Reel "tension" only shows when the real result already has 4+ geese and 6 is still possible.

## Responsible play (built in)

- A permanent bar showing "Play responsibly", session time, net result and RTP
- Reality checks every 15/30/60 minutes with a session summary and a 5-minute break option
- Session time and loss limits. When a limit is reached, play pauses and a new session is only allowed after a 1-minute cool-down
- Autoplay requires a loss limit and stops on features by default, plus an optional single-win stop
- The gamble is optional, fair (50/50) and capped. It can be turned off
- RTP, volatility and frequencies are in the help screen, along with helpline pointers (1-800-GAMBLER, BeGambleAware)

## Art pipeline

Everything in `js/art.js` is marked `[ART PLACEHOLDER]`. Swap a placeholder by returning an `<img>`, `<video>` or `<canvas>` for the rendered asset at the same square size.

**Current look: illustrated.** A middle ground between flat placeholders and bold cartoon: semi-realistic objects with soft shading and thin ink lines, set on jewel-tone panels (sapphire for low symbols, crimson for high, violet wild) inside bevelled gold or silver frames, with engraved gold lettering on dark plaques. Instruments are drawn like the real ones (black-faced altimeter, attitude ball, an A320 side-stick for the wild, the overhead APU START pushbutton). Sully, the goose and the airliner use natural proportions. Final art can push this further toward stylised 3D or the photoreal-but-heightened look in the original brief; the reference notes below apply either way. Whatever the style, Sully stays dignified and kind: no caricature, no mugging.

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
- Golden Hudson: the same plate, graded to sunset gold with rising light particles.

**Cinematics**
- Landing (about 8 s): glide over the river corridor, flare, a long spray plume, settle, ferries converge, passengers on the wings, "155 / 155 SAVED". Hold on the calm aftermath, not the impact.
- Fly-away (about 9 s): skim the water, engines spool, climb past the skyline at golden hour, restrained fireworks, Sully's calm acknowledgement. Subtitle: "this part didn't happen; everything else did."

## Audio

Every cue in `js/audio.js` is synthesised and named for the final recording it stands in for. Cues are rendered once at load and normalised. On iPhone/iPad they play through `<audio>` elements fed WAV data: URIs (in Safari these ignore the silent switch; data: URIs also play in sandboxed in-app viewers that refuse blob: media); elsewhere through Web Audio. Settings → SOUND SETUP plays the jingle through each method in turn, keeps the one the player hears, and if neither is heard shows iPhone fixes (silent mode, open in Safari rather than an app's file viewer) plus diagnostics and the last playback errors. iPhone players get a one-time hint pointing to it. The two background loops (engine hum, cockpit/wind ambience) always play through Web Audio when it is running, because its buffer loops are sample-accurate while `<audio loop>` leaves a gap at each restart; each loop is rendered with its tail crossfaded into its head (engine 6 s, ambience 8 s, whole-cycle lengths) so the seam is inaudible, and on iPhone a silent looping `<audio>` element keeps Web Audio playing with the silent switch on. Ambience plays under the silence and, more quietly, under the Glide respins. To use recordings, replace each cue with a sample: CFM56 engine run-up, spool-down and relight; bird-strike thumps and compressor stalls; Airbus master caution; cabin chime; cockpit wind and avionics hum (the silence); water impact and spray; ferry horns. Music: restrained orchestral on big wins, with a single sustained low note (optional) under the silence. Sully's lines are subtitled. Browser text-to-speech can read them (off by default); final VO should be a respectful sound-alike read, or licensed.

## Rights and licensing

This build is a playable prototype for internal testing with play credits. Before any commercial or public release:
- Using Captain Sullenberger's name, likeness or voice commercially needs his permission (right of publicity). The same applies to any other real crew member named in the game.
- Airline names, liveries and logos (US Airways, now American Airlines), Airbus trade dress and ferry operator branding need licences, or must be removed. The placeholders already avoid them.
- The Rehearsal is referenced only as a theme. No footage, audio, characters or dialogue from the show are used.
- Real-money deployment would need jurisdiction-specific certification of the RNG, RTP and responsible-gambling features.
