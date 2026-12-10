# Free Game Review for Chess.com — Developer Handbook

> **Handoff prompt** — paste into a new chat/model:
> "You're continuing work on Free Game Review (a Chrome extension). Read PROJECT.md, then docs/DECISIONS.md and docs/TASKS.md before changing anything. Follow the conventions listed. Ask before reversing any decision in DECISIONS.md."

This file is for people (and AI agents) working on the code. Users should start with [README.md](README.md).

## What it is
A Chrome extension that gives a chess.com-style Game Review for free. It runs Stockfish locally
in the browser, classifies every move (Brilliant … Blunder), computes accuracy, and shows it in a
panel on the chess.com game page. chess.com's own board is synced with the panel: it jumps to the
reviewed position and shows chess.com's native classification icon and a best-move arrow.

## Status
v1.12.0, public at https://github.com/AzizbekTolibov/free-chess-game-review (latest release v1.12.0), last updated 2026-12-10. Works: loading finished games from chess.com, analysis (~10 s at
depth 14), classification, accuracy, eval graph, move list, PGN paste page, two-way board sync, clickable
counts, chess.com-style UI, a "Review" tab next to Moves / Info / Openings (inside Analysis) and a "★ Free Review" button under
chess.com's Game Review button. Refuses games that are still in progress (fair play).

## How to run / use
1. Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick the `chess-review-ext` folder.
2. Open a finished game on chess.com (e.g. `https://www.chess.com/game/live/<id>`), click the **Review** tab
   (in the Analysis sidebar, right of Moves / Info / Openings) or the **★ Free Review** button. Click Moves / Info / Openings to switch back.
3. After editing code: click the reload icon on the extension in `chrome://extensions`, then refresh the chess.com tab.
4. Testing the panel without Chrome: from the project root run `node tools/serve.js` (port 8765, or set `PORT`).
   Then open
   - `http://localhost:8765/review.html?embed=1` — the panel as it appears on chess.com (no board), or
   - `http://localhost:8765/review.html` — the standalone page (paste a PGN; has its own board).
   In the browser console, `window.__fgrLoad(payload)` loads a chess.com-style game (see "Test payload" below).
   `http://localhost:8765/` itself is a 404 — that's expected. In embedded mode outside chess.com, a console
   warning about postMessage target origin is expected (there's no chess.com parent).

## Tech stack
- Chrome extension, Manifest V3, plain JS/HTML/CSS, no build step — simplest to edit and load.
- Stockfish 19 lite single-thread WASM (stockfish.js 19.0.1, `stockfish-19-lite-single`, ~1.8 MB) (`lib/stockfish.js` + `.wasm`) — runs locally, no server, no SharedArrayBuffer needed.
- chess.js 1.0 ESM (`lib/chess.js`) — move legality, SAN, FEN.
- Piece images: Wikimedia set (`pieces/`, CC BY-SA 3.0), only used on the standalone page.

## File map
| Path | What it is |
|---|---|
| `chess-review-ext/manifest.json` | Extension manifest (content scripts, web-accessible resources, CSP allowing WASM) |
| `chess-review-ext/content.js` / `content.css` | Runs on chess.com: detects game URL, adds the Review tab + launch button, opens the panel (iframe docked on the sidebar), fetches game data from `/callback/live/game/<id>`, refuses unfinished games, relays sync messages |
| `chess-review-ext/page-bridge.js` | Runs inside chess.com's page (MAIN world): drives `wc-chess-board`'s `game` API — go to ply, draw effects/arrows, report board moves |
| `chess-review-ext/review.html/.css/.js` | The review panel UI + engine loop + classification. Embedded mode = `?embed=1` |
| `chess-review-ext/tab-fx.js` | Animated WebGL yellow "aurora + sparkles" shader behind the Review tab (faster + more sparkles while active) (30 fps, pauses off-screen, still frame for reduced motion, CSS fallback). Exposes `fgrAttachTabFx(tab)`; loaded before content.js |
| `chess-review-ext/explain.js` | Plain-language move explanations (forks, attacks, hanging pieces, mates, missed chances) built from the engine line + chess.js board facts |
| `chess-review-ext/background.js` | Toolbar icon opens `review.html` as a standalone page |
| `chess-review-ext/lib/` | Stockfish + chess.js + their licenses |
| `assets/` | Screenshots used by README |
| `tools/serve.js` | Tiny static server for testing the panel in a normal browser tab |
| `docs/` | DECISIONS (why), TASKS (todo), WORKLOG (history); also the GitHub Pages site: `index.html` (landing page, SEO meta + JSON-LD), `img/` (incl. `social.png` 1280×640 share card), `sitemap.xml` |

## Data & integrations
- `https://www.chess.com/callback/live/game/<id>` (or `/daily/`) — fetched by content.js with the user's session. Returns `game.moveList` (TCN-encoded), `game.pgnHeaders`, `game.isFinished`, `players.top/bottom`.
- Fair play: if `game.isFinished !== true` the panel shows an error and nothing is analyzed.
- Eval bar: the panel sends `evalBar {white %, text, whiteBetter}` with each `fgr-sync`; page-bridge draws `#fgr-evalbar` inside chess.com's empty `#board-layout-evaluation` slot, follows `getOptions().flipped`, and removes itself if chess.com shows its own bar there or the review closes.
- Engine pool: `POOL_SIZE` = min(6, cores−1) single-threaded Stockfish workers (Hash 16 MB each) pull positions from a shared index; positions finish out of order, so code must tolerate gaps in `S.evals` during analysis.
- Owl coach: `#owl` in review.html holds an `<img>`; `setOwl(mood)` swaps it to `owl/<mood>.webp` (think/idle/happy/wow/hmm/worried/shocked: transparent looping animated WebP, 180x156, 12 fps, ~270 KB each; `owl/still.png` for reduced motion). Source clips: ElevenLabs videos on green screen in `owl-mascot/` (not committed), keyed with a Python/PyAV script. `coachSummary()` greets after analysis (`S.greet` until the user moves).
- Long board jumps are silent: page-bridge sets `game.setOptions({playSounds:false})`, steps to one move before the target, restores the user's own setting 60 ms later and steps the last move (exactly one sound).
- chess.com board API (undocumented): `document.querySelector('wc-chess-board').game` — `selectLineStart()`, `moveForward()/moveBackward()`, `getSelectedNode().ply`, `markings.addOne({type:'effect', data:{square, type}})`, `markings.addOne({type:'arrow', data:{from,to,color}})`, `markings.removeOne(id)`.
- Effect type names: Brilliant, GreatFind, BestMove, Excellent, Good, Book, Forced, Inaccuracy, Mistake, Miss, Blunder.
- Cache: `chrome.storage.local` key `fgr:<gameId>:sf19:d<depth>` = per-position evals (engine tag in the key so a new engine never reuses old results; bump `ENGINE_TAG` in review.js when the engine changes). Pref `fgrDepth19`.
- No servers, no analytics, no API keys.

## Conventions
- UI follows chess.com's dark sidebar look (tokens in `review.css :root`): page `#302e2b`, panel `#262522`,
  text `rgba(255,255,255,.85)`, muted `rgba(255,255,255,.5)`, green `#81b64c` with `#45753c` bottom edge,
  system font stack `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Helvetica, Arial, sans-serif`,
  scrollbars `scrollbar-color: rgba(0,0,0,.5) transparent; scrollbar-width: thin` (same as chess.com).
- Do not copy chess.com's images, fonts or logo into the extension; draw our own icons (CSS/SVG).
- Panel ↔ content.js messages: `fgr-ready`, `fgr-loading`, `fgr-game`, `fgr-error`, `fgr-close`, `fgr-sync`, `fgr-board-ply`, `fgr-resync`. content.js ↔ bridge: `source: "fgr-bridge"` / `"fgr-page"`.
- Don't change classification thresholds or the engine loop without logging it in DECISIONS.md.
- Never remove the unfinished-game guard.
- License: GPL-3.0 (required because Stockfish is GPL-3.0).

## Known issues & limits
- Classifications approximate chess.com's; Brilliant/Great use simple heuristics.
- Debug: `window.__fgrState()` in the panel console returns evals + classifications for checking labels.
- Board sync depends on chess.com's undocumented board API; a chess.com update can break it (panel still works).
- Docking uses `.board-layout-sidebar`; the Review tab clones a `.underlined-tabs-component .underlined-tabs-tab` (the Moves / Info / Openings row) and the panel docks under that row; the inline button looks for a link/button with "Game Review" text. If chess.com renames these, it falls back to the right-hand drawer and floating button.
- Standalone page: no way to load a second PGN without reloading the page.
- The coach bubble's height changes with text length, so the content below shifts slightly between moves.

## Next steps
1. Chrome Web Store listing (needs a developer account + store screenshots).
3. Optional: "Retry" mode — practice the position before a mistake.
4. Small polish: "New PGN" button on the standalone page; fixed coach bubble height.

## Test payload (Morphy vs Duke Karl / Count Isouard, Paris 1858 — "The Opera Game", public domain)
```js
window.__fgrLoad({id:"opera-1858",moveList:"mC0KgvZRlB6EBKEvdvRKfA!Tvr70bsYQcMXHsHQHAH5Zec47dZ7Zhd0SHZTZr5Z5d7",headers:{White:"Paul Morphy",Black:"Duke Karl / Count Isouard",Result:"1-0"},initialFen:null,orientation:"w"})
```

## Releasing a new version
1. Bump `version` in `chess-review-ext/manifest.json` and add a CHANGELOG entry.
2. Commit and push to `main`.
3. Build the zip with git (forward-slash paths; don't use PowerShell Compress-Archive):
   `git archive --format=zip -o dist/free-game-review-vX.Y.Z.zip HEAD:chess-review-ext`
4. `gh release create vX.Y.Z dist/free-game-review-vX.Y.Z.zip --title "vX.Y.Z — …" --notes-file notes.md`
