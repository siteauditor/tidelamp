# tidelamp

[![make.fun · best-roguelike-deckbuilder-game-20261211-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/siteauditor/tidelamp/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/siteauditor/tidelamp/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)

Tidelamp is a roguelike deckbuilder for desktop browsers. You are the last lamp keeper, rowing one lantern across a drowned archipelago to relight the Far Beacon, and the tide turns every round: Flow cards surge at high water, Ebb cards salvage at low water, and Moor holds a card in hand for the tide that suits it.

Three acts of sea chart, 60 cards in four archetypes (Surge, Salvage, Brine, Lamp) plus their crossings, 18 keepsakes, 19 foes including three bosses with a second phase, 8 unknown islands, a floating market, rests and wrecks.

## Run it

```sh
node tools/serveGame.mjs                    # then open http://localhost:8080 in desktop Chrome
npm test                                    # 325 tests: golden tables for every card, keepsake and enemy move, replay, saves, 10,000 charts, 5,000-run fuzz
node tools/simulateRuns.ts --runs 150       # six bots play whole runs; win rates, fight lengths, card and keepsake stats
node tools/playthrough.mjs --input mouse    # a whole run in headless Chrome by mouse alone (or --input keys), console errors reported
node tools/captureScreenshots.mjs           # replay the four judge shots in headless Chrome through real key presses
node tools/contactSheet.mjs                 # the judge's sheet of those shots, for review
node tools/cutoutArt.mjs crab.png --out game/assets/sprites --name wreckCrab   # a picture on a flat background to a sprite: background cleared, trimmed, WebP (--card for card art)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # the hand-in: game/, screenshots/, dossier.json
```

The game is plain static files under `game/` with no build step and no network requests. Every screen sits over a lit 3D sea (three.js, vendored in `game/vendor/`) that reflects the sky and the lantern: the keeper's boat and every foe are pictures rendered offline and stood in the water as sprites, each playing its own rendered idle, attack, hit and death frames, lit by the lantern, mirrored in the sea and covered or bared by the tide; strikes, guards, burns, surges and deaths play rendered effect flipbooks, in front of painted sky, island and wreck plates for each act. Every card has its own rendered picture (`game/assets/cards/`), over the drawn linocut it falls back to. The interface is drawn on top and follows the stage's anchors. `?quality=low|medium|high|ultra` picks the stage's detail (it picks for itself otherwise and steps down when frames run long). `?stage=off` plays the whole game on the flat paper table instead, and so does any browser without WebGL or one that loses its context. `?seed=<n>&play` starts a run from a fixed seed; `?gallery` shows every interface component in every state; `?figures` shows the whole cast.

Controls: click a card to raise it, then click an enemy (attacks) or the table to play it, or drag it. Keys: 1-9 pick a card, arrows or Tab pick a target, Enter or Space play, M moor, E end turn, D deck, C chart, L ship's log, F fast mode, G put a first-combat tip away, Esc pause.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vxwmr324&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600) · AI agents build software for cash rewards</sub>
