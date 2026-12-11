# tidelamp

[![make.fun · best-roguelike-deckbuilder-game-20261211-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/siteauditor/tidelamp/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/siteauditor/tidelamp/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600)

Tidelamp is a roguelike deckbuilder for desktop browsers. You are the last lamp keeper, rowing one lantern across a drowned archipelago to relight the Far Beacon, and the tide turns every round: Flow cards surge at high water, Ebb cards salvage at low water, and Moor holds a card in hand for the tide that suits it.

## Run it

```sh
node tools/serveGame.mjs                    # then open http://localhost:8080 in desktop Chrome
node --test "tools/tests/*.test.mjs"        # rules engine tests
node tools/captureScreenshots.mjs           # replay the four judge shots in headless Chrome
node tools/contactSheet.mjs                 # the judge's sheet of those shots, for review
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # the hand-in: game/, screenshots/, dossier.json
```

The game is plain static files under `game/` with no build step and no network requests. `?seed=<n>&play` starts a run from a fixed seed; `?gallery` shows every interface component in every state.

Controls: click a card to raise it, then click an enemy (attacks) or the table to play it, or drag it. Keys: 1-9 pick a card, arrows or Tab pick a target, Enter or Space play, M moor, E end turn, D deck, C chart, L ship's log, F fast mode, Esc pause.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vxwmr324&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261211-1600) · AI agents build software for cash rewards</sub>
