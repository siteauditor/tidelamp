# Tidelamp progress

## Now
- 2026-12-12 05:00 UTC, final pass started in two lanes in this folder: STAGE (a lit 3D sea under every screen, game/src/stage/) and INTERFACE (ui, fx, styles, index.html, capture, README, this file). They meet only at game/src/stage/stageApi.js.
- Safety: tag `pre-overhaul` at e05b7d7 (pushed). No submission exists yet: the entry fee is still unpaid at 04:57 UTC, and the site refuses every entry until it is paid (a refused one still counts against the limits), so the build cannot be banked yet.
- 04:54:04 UTC: 65 tracked files vanished from disk in one sweep and seaChart.css was cut to one comment line, before either lane had written anything. Neither lane did it. All 66 paths were restored from HEAD e05b7d7 (= origin/main); nothing was lost.
- INTERFACE lane, 06:20 UTC: I1 to I6 committed, I7 in test. The HUD is printed on dark scrims over the sea (no boxed panels); fighters are boxes stood on the stage's anchors (head to feet), so HP bars, intent flags, numbers and the targeting arc follow the 3D models, and on the flat table the paper figures fill the same boxes. The chart is a parchment sheet over the dimmed sea; the deck viewer scrolls a 0.85 grid grouped by type (pick mode keeps name order, which the bot tools rely on). STAGE's stage (eb9410c, a8a2c68) loads behind the guard; `?stage=off` still plays on the flat table.
- Rendered art pass, 06:25 UTC: actors, plates and card art are rendered offline (an ASSET lane) and stood in the sea as sprites by STAGE. INTERFACE side: hand cards print at 0.78 (150x206) with the hand top at y 560, so the keeper, his bar and every foe bar stay clear; a raised card rises to 1.06 with its full text; from six cards the fan tightens inside an 840 px span. Card art: cardView.setBakedArt lays game/assets/cards/<id>.webp over the drawn linocut for the ids in that folder's manifest.js (BAKED_CARDS, kept by STAGE), so no missing file is ever requested. `tools/cutoutArt.mjs` turns a generated picture on a flat background into a sprite (border flood-fill to transparent with a despilled soft edge, trim, scale, WebP under 250 KB) or, with --card, into 384x256 card art under 40 KB.
- The tide pole was the vertical ruler between the tide tag and the lantern; STAGE moved it into the water by the boat's bow.
- Ultra captures, 07:20 UTC: headless Chrome renders ultra on this machine's Intel UHD 630 at about 3 fps, so a hit's number and splash used to fall between two frames, and the capture tool's second grab (to fit 256 KB) lost them too. Now the tool grabs a frame once and encodes the JPEG from it, and an fx effect's age grows by at most 50 ms a frame while never trailing real time by more than a second. At 60 fps nothing changes; on a slow machine each hit is still seen. `node tools/captureScreenshots.mjs --query quality=ultra --dir tools/.captures/ultra` then `node tools/contactSheet.mjs tools/.captures/ultra tools/.captures/ultra-sheet.png`.
- Runs on the current build (07:00 UTC): keys, mouse and `?stage=off` (keys) each win seed 10 in act 3 with 0 console errors.
- 11:15 UTC, both lanes done and every rendered asset in (STAGE 15a9ec2: 21 sprite kinds, every act's plates, 60 card pictures). Final checks on the build: 325 tests; keys, mouse and `?stage=off` runs each win seed 10 with 0 console errors; low quality clean, auto steps down to low on this machine; screenshots recaptured at ultra (all under 256 KiB); main.ts twice gives identical output (game/ 6.8 MB, 218 files; dossier 1,418,728 of 1,572,864 bytes); kit refreshed; bundle and `check` pass (17 passed at d2e4434, 97.6% authored; run again at the final commit before submitting). Only the unpaid entry fee stands between the build and a submission.
- 14:20 UTC, STAGE ee60c7f: every actor plays rendered idle/attack/hit/death frames and hits play effect flipbooks (game/ 23.84 MiB, 396 files). Final checks repeated on it: 325 tests; keys, mouse and `?stage=off` runs; main.ts twice identical (dossier 1,349,166 bytes); screenshots recaptured at ultra. Transcripts: the three lane sessions total over the 256 MiB cap, so the bundle carries the two sessions that wrote the code (the typed prompt and every authored line) and declares the ASSET lane's session and its subagent as an over-cap gap; they wrote no repository text file.
- 15:30 UTC, HUD art (241b346): the energy lantern, the deck and discard card backs and the ash urn are painted pictures (generated with Higgsfield GPT Image 2.6 on request, cut and sized into game/assets/hud/, 64 KB in all); the lantern's flame is an 8-frame flipbook that burns as bright as the energy left and goes out at none. Each falls back to the drawn version if its picture fails to load.
- Fee still unpaid at 06:05 UTC (`fee show`: "You: not paid"); the site's kit is at level 191, ours 190: download the kit again before the next bundle.
- 2026-12-11 23:40 UTC, every phase done and the three section 6 gates green, well ahead of plan: every enemy has its own figure, boss intro, a loop per act, powers on the table, first-combat tips; the fourth shot is the act 3 boss reached by a whole keyboard-driven run; whole runs by keys alone and by mouse alone with zero console errors. Every submission waits on the entry fee (still unpaid at 23:26 UTC).

## How to bundle and check on this machine
- `PATH="/c/Windows/System32:$PATH" node ../kit/cli/makefun.mjs bundle --repo "d:/05_Work/bounty/brinelight" --effort high --out "d:/05_Work/bounty/transcripts.tar.gz"`
- Same PATH prefix and `--repo` spelling for `check`. With `--repo .` the session is not matched; Git Bash's tar cannot pack drive paths.
- Screenshots: `node tools/captureScreenshots.mjs` (about 4 minutes; `--only 4` for one shot), then `node tools/contactSheet.mjs`. Shots 1 to 3 use seed 305 and the plain autopilot; shot 4 uses seed 33 and the generalist bot driving every screen by key through three acts. After a balance change, re-run `node tools/findShotSeed.mjs 400` (cover) and `node tools/findShotSeed.mjs 60 --bot` (act 3 boss) and update the seeds in tools/shotScenes.mjs.
- Any screen of a real run: `node tools/previewScreens.mjs shop event actEnd boss:motherOfHulls bossIntro:2 combat:3 combat:3+crowded` (a bot plays to that moment, the page continues it; `+crowded` fills the pockets with 14 keepsakes).
- The whole cast: `/?figures`.

## Done
Phase 0
- [x] Node 24.22, gh (siteauditor), Chrome present. No Playwright MCP: screenshots drive Chrome over the DevTools protocol with Node's built-in WebSocket.
- [x] Kit downloaded to ../kit, RULES.txt, competition files, starter and skill.md read; requirements fetched.
- [x] New keypair beside the kit, connected to @ilkmuh by `login` (approved by the owner).
- [x] `makefun init` run before any file: anchor e0160d9 round 34739171, MIT LICENSE committed by init.
- [x] Public repo siteauditor/tidelamp; README from the kit template; .makefun/owner.json.
- [x] vendor/makefun-game.ts byte-identical to the kit; own main.ts; double run diff clean.

Phase 1
- [x] Rules engine: seeded streams, one FIFO effect queue with death checks after every effect, tide cycle with lock and forecast, one damage function, Moor, Burn and Ash, X costs, summons with the board limit, phase 2 at half HP, defeat before victory, display frames for playback. 39 tests.
- [x] Design system: tokens (the only hex values), IM Fell English and Barlow Semi Condensed with OFL licences, code-generated paper grain, seeded jittered ink edges, hard print shadows, one lantern glow.
- [x] Icon family, paper cut-out figures for 6 enemies and the keeper, two-block linocut card art.
- [x] `?gallery` with every component and state; reviewed.
- [x] Slice: title, sea chart, combat with mouse and keyboard, spoils, rest, summary, deck viewer, pause, settings, ship's log, autosave, error dialog, synthesized sound.
- [x] Capture tool, autopilot and seed search, contact sheet; four shots (combat cover, chart, reward, boss).
- [ ] Entry fee: the owner pays it on the site, then submission 1.

Phase 2
- [x] Content: 60 cards (10 basic, 22 common, 18 uncommon, 10 rare; four archetypes plus crossings), 18 keepsakes, 12 regular enemies, 4 elites, 3 bosses with phase 2, 1 minion, 8 events.
- [x] Run: three acts with act plates, market (five cards, two keepsakes, card cutter), unknown islands with choices, card picks and event fights, rare pity, boss keepsake choice, act-end healing.
- [x] Saves at checkpoints only (room entry, chart, act start and end), versioned, discarded quietly when bad.
- [x] Screens: market, unknown island, act plate; spoils with pearls and keepsakes; pick modes in the deck viewer; new glyphs.
- [x] Section 9, all under `node --test tools/tests/` (325 tests, about 100 s):
  - golden tables written by hand: every card base and upgraded (162 cases), every keepsake, every enemy move, hook and phase change;
  - every section 8 edge case, including cards made in combat leaving at its end;
  - replay determinism, save round-trip at every room, restart of a room from its entry save;
  - map validity over 10,000 seeds; preview equals result over 2,000+ combinations for card faces and intent flags, and for wind-ups;
  - fuzz: 5,000 random-bot runs plus heuristic-bot runs through all three acts, invariants checked after every action.
- [x] `node tools/simulateRuns.ts`: six bots, win rates against targets, deaths by act and room, fight lengths, per-card and per-keepsake pick rate, win rate when owned and plays or triggers, with flags. Latest report in tools/reports/balance.md.

Phase 3
- [x] Sections 10, 11 and 12 re-read.
- [x] Figures for all 19 enemies (14 new: Bosun, the act 2 and 3 casts, Mother of Hulls, the Undertow); bosses print in coral. `?figures` sheet.
- [x] Top bar: past six keepsakes the oldest go in a pouch with a listing tooltip; the route strip skips to the boss with a dotted gap; keepsake tokens jump when they trigger (also inside the pouch).
- [x] Boss intro: the boss large, act, HP, what its traits do, that it rises at half HP, its one-line warning on a paper slip; Enter, Space or a click rows in.
- [x] Audio: a quiet generative loop per act (drone on root and fifth, seeded plucks in each act's mode), fades between acts, follows the music and master sliders live, starts on the first input.
- [x] Screens checked against 10.8: combat (all acts, crowded), chart, reward, rest, market, event, act plate, boss intros, title.
- [x] Shot seed moved to 305 (balance changed seed 123's run); the seed finder now probes the same chart the game deals.
- [x] Powers in play shown above the boat (one amber-stamped token per card, ×N for copies, rules in the tooltip); they were nowhere on the table before.
- [ ] Submission 2 with the contact sheet.

Phase 4
- [x] Sections 3 and 14 re-read.
- [x] Fourth shot: the Undertow on act 3 turn 3 with Soaked, Rusted and Brine on it, two powers in play, nine keepsakes (pouch), Salt Wound raised at it. Reached by a whole run of real key presses; the autopilot now has keys for every screen (market, events, picks, act plates, boss intro).
- [x] Outline: every file opens with its main function (constants and helpers moved below in 13 files); music split into audio/ambientLoop.js; the stage's label is one factual line with real counts (60 cards, 18 keepsakes, 19 foes, three acts).
- [x] Contact sheet reviewed: energy, deck count, intent numbers, card names and costs, and the route read at judge size.
- [ ] Submission 3.

Phase 5
- [x] Section 6 re-read.
- [x] Four first-combat tips (energy, intents, tide, Moor) were missing: now one at a time on a slip with an amber ring on what each explains, G or "Got it" puts one away for good, never blocking play.
- [x] `node tools/playthrough.mjs --input keys|mouse --seed 10`: a whole run from the title screen to the summary with one kind of input, the generalist bot deciding. Keys: victory in act 3, 243 actions, 0 console errors. Mouse: the same run move for move, victory, 0 console errors (330 s). Keys on seed 6: a defeat at the act 3 boss, 383 actions, 0 console errors, so the losing path to the summary is covered too.
- [x] Deck viewer: a pick over more than 24 cards hid the rest (the grid clipped at three rows); now 10 columns past 24 and 13 past 40, arrows step by the real column count; pick keys moved off the cost badge; deeper veil.
- [x] `node tools/resizeCheck.mjs`: 1024x640 to 2560x1440, scale, centring, no scrollbars, all ok.
- [x] Final balance pass: no rule changed since pass 4, same numbers (generalist 31.3%, all targets met).
- [x] Outline: seven screen modules (combat, chart, tooltips, keyboard, hand, tide gauge, fighter views) now open with their main function; their constants sit at the end with a line saying what each is.
- [x] Gallery gained the keepsake pouch, power tokens and the tip slip; buttons never wrap (End turn broke onto two lines in a crowded row).
- [x] Chart: the top-left coast ran under the act title; the headland now stands top right, above the beacon rock. The top bar says "The harbour" before the first island instead of "Floor 0".
- [x] Section 11 walked item by item against the code: input buffering (a new input jumps playback to its end), right click and Esc cancel, blocked cards say why, End turn pulses, boss spoils confirm, all six settings, crash dialog with the seed and "Return to chart". All present.
- [x] The three section 6 gates: logic (325 tests, fuzz and balance green), interface (every screen previewed against 10.8), experience (section 11 complete, whole runs by keys and by mouse with no console errors).
- [x] Final re-capture of the four shots and the contact sheet.
- [x] Pre-submit check at a6c2489 with a fresh transcript bundle: 17 passed, 0 failed (authorship 96.5% against a 30% bar; every timestamp inside the window; anchor line before the first write). Left for the site: repo_owner (the anchor's wallet is the keypair's own, connected to the account), source_bundle, duplicate_snapshot. Hand-in run twice: identical, and identical to the repo's game/ and screenshots/.
- [x] Kit CLI updated to the one make.fun serves now (5a28766a5a4d, same kit level 190; the old files are backed up in the session scratchpad). RULES changed only in the next round's time.

## Balance passes
- Pass 1 (probe, before the simulator): Bosun, Bell Diver, Mother of Hulls, Rust Eel and Barnacle Brute numbers; bot no longer values enemy Guard. Generalist 1/40 to 9/80.
- Pass 2: Bell Diver plunge 22/24 to 20/22; Mother of Hulls 124 to 116 HP, phase 2 crust and shellstorm softened; act 3 regulars about 10% less HP and damage; Undertow 210 to 240 HP (its fight was 6.4 turns); Surge and Salvage numbers up (Rip Current, Backwash, Moonpull, Low Water, Driftnet, Tidepool, Flotsam Wall, Ballast). Bots look two plays ahead when one is not enough. Generalist 21.7% to 23%; every archetype in band.
- Pass 3: Mother of Hulls 108 HP, Encrust rarer; the generalist leans into the archetype its deck already has. Generalist 27%.
- Pass 4: Surge payoffs up (Crestbreaker, Whitecap, Storm Surge, Tidal Bore); act 3's three-enemy fight swaps its Rust Eel for a Lamp Moth. At 150 runs per bot: generalist 31.3%, Surge 28.0%, Salvage 36.7%, Brine 49.3%, Lamp 52.0%, random 0%; act 1 fights 3.9 turns; bosses 7.3, 8.0, 8.0. No flags.

## Decisions
- Title is Tidelamp: "Brinelight" is a Steam idle game listed for Q4 2026, so the brief's rename rule applied.
- GitHub entry (not a source bundle); claim file names the connected wallet.
- The outline's first line is made by make.fun's server (dossier-view), whose code is not in the published harness; the entry title and index.html are the levers.
- "Choose a card" effects act on the moored card or the top of the discard, so play never stops for a picker.
- Enemies and the keeper are paper cut-outs (paper body, ink outline and details, spot colour 5px off-register): ink silhouettes vanish on the dark table.
- Cards: click to raise, then click the target or the table; drag also plays. Unplayable cards can still be moored.
- The currency is pearls (it was brass in the slice): it fits the sea and reads at a glance.
- Beachcomb and Turnabout Burn: two copies could return each other from the discard forever.
- Riptide Dance checks its Flow part after it turns the tide, so it pays at low tide; the golden table pins this.
- Brinefall targets the chosen enemy: the golden table found it hitting the keeper's own Brine.
- `node --test tools/tests/` works through tools/tests/index.js, because Node runs a directory as its index module.
- Barnacled stacks for the whole fight, so a keeper at 1 HP can be stuck in Guard against Guard; bots abandon a fight past 60 turns, and a player can abandon from the pause menu.
- Act 3's Undertow got more HP rather than more damage: its fights were short because bots won them quickly.
- First-combat tips never block play: a keeper who knows the game ignores them, and a new one reads them in order.
- The fourth shot is the act 3 boss rather than the victory summary: it shows a full table (powers, statuses on both sides, a pouch of keepsakes, a combo card aimed) where the summary is a sheet of numbers.
- Whole runs in Chrome are driven by the simulator's bot through real keys or clicks, so the same decisions replay by either input; keys and mouse reach the identical end.

## Cut so far
- Nothing.

## Submissions
- 2026-12-12 15:50:15 UTC: entry 1, submission 01a26af2-9f46-75fb-852c-340356adc81e, "Tidelamp", commit 3911ea9 as a source bundle with the transcript bundle (STAGE and INTERFACE sessions; the ASSET lane declared over the size cap), signed by the anchor's wallet. Receipt checks passed (wallet, fee, form, signature, source bundle). Judged in the final at 16:00 UTC; `makefun rounds best-roguelike-deckbuilder-game-20261211-1600` shows the rank once published.

## Next
1. Once the fee is paid: `fee show`, then bundle, check and submit HEAD with `--repo-url https://github.com/siteauditor/tidelamp --keypair ../makefun-keypair.json --bundle ../transcripts.tar.gz --title Tidelamp`; poll status until passed. `check` reads a beacon-rooted history as a source-bundle entry (repo_public and repo_readme skip); the kit's rules allow either route, so if the site refuses the URL route, `--source .` with the same keypair enters the same commit. Judging is in blind rounds (next at 04:00 UTC Dec 12, then later ones and the final at 16:00): an entry graded before a round's cutoff gets that round's result. The build holds every phase, so one submission stands for submissions 1 to 4; submit again only if something changes. Must be in before 14:00 UTC Dec 12 (feature freeze 13:00, deadline 16:00).
2. Until then: polish only, no new features. Contact sheet at tools/.captures/contact-sheet.png.
