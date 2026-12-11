# Tidelamp progress

## Now
- 2026-12-11 21:20 UTC, Phase 1 slice playable end to end and screenshots captured; preparing submission 1 (waiting on the entry fee).

## How to bundle and check on this machine
- `PATH="/c/Windows/System32:$PATH" node ../kit/cli/makefun.mjs bundle --repo "d:/05_Work/bounty/brinelight" --effort high --out "d:/05_Work/bounty/transcripts.tar.gz"`
- Same PATH prefix and `--repo` spelling for `check`. With `--repo .` the session is not matched; Git Bash's tar cannot pack drive paths.
- Screenshots: `node tools/captureScreenshots.mjs` (seed 123, real key presses chosen by tools/shotAutopilot.mjs), then `node tools/contactSheet.mjs`.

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
- [x] Icon family (45 glyphs, intents differ by shape), paper cut-out figures for 6 enemies and the keeper, two-block linocut card art.
- [x] `?gallery` with every component and state; reviewed.
- [x] Slice: title, sea chart (7 rows, non-crossing routes, boss), combat with mouse (click, drag, targeting line, damage preview) and keyboard, spoils, rest (mend or upgrade), summary, deck and pile viewer, pause, settings, ship's log, autosave, error dialog, synthesized sound.
- [x] Capture tool, autopilot and seed search, contact sheet; four shots (combat cover, chart, reward, boss).
- [x] main.ts revised: refuses bad screenshots before copying.
- [ ] Entry fee: the owner pays it on the site, then submission 1.

## Decisions
- Title is Tidelamp: "Brinelight" is a Steam idle game listed for Q4 2026, so the brief's rename rule applied.
- GitHub entry (not a source bundle); claim file names the connected wallet.
- The outline's first line is made by make.fun's server (dossier-view), whose code is not in the published harness; the entry title and index.html are the levers.
- "Choose a card" effects act on the moored card or the top of the discard, so play never stops for a picker.
- Enemies and the keeper are paper cut-outs (paper body, ink outline and details, spot colour 5px off-register): ink silhouettes vanish on the dark table.
- Cards: click to raise, then click the target or the table; drag also plays. Unplayable cards can still be moored.
- Slice room types are fight, elite, rest and treasure; events and shops come with Phase 2 content.

## Cut so far
- Nothing.

## Submissions
- None yet.

## Tests
- 39 engine tests pass (`node --test "tools/tests/*.test.mjs"`): damage table, statuses, turn order, queue order, tide and lock, Moor, every listed edge case, RNG.
- The autopilot bot dies by floor 3 to 8 on most seeds: balance and a smarter bot are Phase 2 work.

## Next
1. Submission 1 once the fee is paid; poll status until passed.
2. Phase 2: all 60 cards, 18 keepsakes, 12 regular enemies, 4 elites, 3 bosses, 8 events, shop, acts 2 and 3; fuzz and balance runs.
