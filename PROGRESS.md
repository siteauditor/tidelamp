# Tidelamp progress

## Now
- 2026-12-11 20:34 UTC, Phase 0 (setup) done on schedule; Phase 1 starts.

## How to bundle and check on this machine
- `PATH="/c/Windows/System32:$PATH" node ../kit/cli/makefun.mjs bundle --repo "d:/05_Work/bounty/brinelight" --effort high --out "d:/05_Work/bounty/transcripts.tar.gz"`
- Same PATH prefix and `--repo` spelling for `check`. With `--repo .` the session is not matched; Git Bash's tar cannot pack drive paths.
- Phase 0 check: everything credited (81/82 lines authored, thinking_fresh pass); thinking_revised waits for main.ts's second revision.

## Done
Phase 0
- [x] Node 24.22, gh (siteauditor), Chrome present. No Playwright MCP: screenshots will drive Chrome over the DevTools protocol with Node's built-in WebSocket.
- [x] Kit downloaded to ../kit, RULES.txt, competition files, starter and skill.md read; requirements fetched.
- [x] New keypair beside the kit, connected to @ilkmuh by `login` (approved by the owner).
- [x] `makefun init` run before any file: anchor e0160d9 round 34739171, MIT LICENSE committed by init.
- [x] Public repo siteauditor/tidelamp with About, homepage and topics; README from the kit template; .makefun/owner.json.
- [x] vendor/makefun-game.ts byte-identical to the kit (sha256 dc671875...); own main.ts; double run diff clean.
- [ ] Entry fee: the owner pays it on the site before submission 1.

## Decisions
- Title is Tidelamp: "Brinelight" is a Steam idle game listed for Q4 2026, so the brief's rename rule applied.
- GitHub entry (not a source bundle); claim file names the connected wallet so ownership holds even if GitHub is not linked.
- The outline's first line is made by make.fun's server (dossier-view), whose code is not in the published harness; the entry title and index.html are the levers.

## Cut so far
- Nothing.

## Submissions
- None yet.

## Tests
- No engine yet.

## Next
1. Phase 1: engine core with tests (RNG, zones, turn order, damage, queue, tide, moor).
2. Design tokens, fonts, paper grain, component gallery; review against the checklist twice.
3. Combat style frame, vertical slice, capture tools, submission 1.
