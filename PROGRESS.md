# Tidelamp progress

## Now
- 2026-12-11 23:50 UTC, Phases 3 and 4 done: every enemy has its own figure, boss intro, a loop per act, powers on the table; the fourth shot is now the act 3 boss reached by a whole keyboard-driven run. Submissions 1 to 3 wait on the entry fee (still unpaid at 23:20 UTC). Phase 5 next.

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

## Cut so far
- Nothing.

## Submissions
- None yet.

## Next
1. Submission 1 once the fee is paid; poll status until passed.
2. Submissions 2 and 3 can collapse into one once the fee is paid: the build already holds Phase 3 and 4 work. Contact sheet at tools/.captures/contact-sheet.png.
3. Phase 5 (re-read section 6): three full browser runs with real inputs (one keyboard only, one mouse only), resize tests, clean console, final balance pass (watch the generalist, 31.3%), final re-capture, the three gates; submission 4 before 14:00 UTC Dec 12.
