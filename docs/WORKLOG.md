# Worklog

## 2026-12-10 — Build extension + board sync
Done: MV3 extension with local Stockfish review panel on chess.com; TCN decoding; classification + accuracy; PGN page; two-way sync with chess.com's board using its native effect icons and arrows; clickable counts.
Team: Boss only (small enough to do directly).
Open: —

## 2026-12-10 — Match chess.com's UI
Done: Captured chess.com sidebar styles from the live page; panel restyled (coach bubble, graph, players/accuracy, classification table, chess.com move list, sticky controls, SVG icons); embedded mode drops duplicate board; panel docks over chess.com's sidebar; inline launch button under Game Review. Project docs + test server added.
Team: UI Builder (sonnet) — restyle + docking, 1 round · QA Inspector (sonnet) — 6/6 criteria pass, edge cases pass, 3 minor findings + docs gap (fixed) · Boss — style capture, review, live-page simulation of docking/button, docs.
Open: verify docking with the reloaded extension; minor polish items in TASKS.md.

## 2026-12-10 — Review tab in chess.com sidebar
Done: Inspected chess.com tab bar (div.tabs-tab, data-tab, tabs-active); added cloned "Review" tab with star icon; panel docks under the tab bar; chess.com tabs switch back; version 1.2.0. Verified by running the tab code on the live page (styling, open/close, board untouched).
Team: Boss only (small enough to do directly).
Open: confirm with the reloaded extension.

## 2026-12-10 — Scrollbars
Done: Panel scrollbars match chess.com (`scrollbar-color: rgba(0,0,0,.5) transparent; scrollbar-width: thin`, read from chess.com stylesheet).
Team: Boss only.

## 2026-12-10 — Fewer false blunders
Done: Dumped evals for the test game; found missed punishments counted as blunders. Refined Miss rule (opponent erred ≥10%, mover ≥60%, no worse than before their error −15%). White blunders 5→2, misses 1→4; Black keeps 3 real blunders. Added `window.__fgrState()` debug hook.
Team: Boss only.
Open: check labels on a few more games.

## 2026-12-10 — Public GitHub release
Done: Fair-play guard (finished games only); scrubbed personal data; GPL-3.0; README/PRIVACY/CHANGELOG/CONTRIBUTING/SECURITY/issue forms/llms.txt; screenshots with the public-domain Opera Game; public repo AzizbekTolibov/free-chess-game-review with 20 topics; release v1.3.0 with install zip (rebuilt via git archive for cross-platform paths).
Team: Boss only.
Open: Chrome Web Store listing.

## 2026-12-10 — Review tab moved into Analysis
Done: Review tab now next to Moves / Info / Openings; v1.4.0 release.
Open: confirm after reloading the extension.

## 2026-12-10 — Stockfish 19
Done: Engine → Stockfish 19 Lite (stockfish.js 19.0.1 lite-single); depth presets 12/14/16; engine-tagged cache; benchmarked vs 17.1; v1.5.0 release.
Open: none.

## 2026-12-10 — Move explanations
Done: explain.js (forks, attacks, hanging pieces, material, mates, misses, recaptures); chips in coach bubble; tested on a real 56-ply game; v1.6.0.
Open: confirm on chess.com after reload.

## 2026-12-10 — Animated Review tab
Done: tab-fx.js WebGL aurora/sparkle shader + label shimmer; tuned live on chess.com; v1.7.0.
Open: none.

## 2026-12-10 — Tab effect: yellow, active motion, underline fix
Done: gold palette; active state speeds flow 2.4x and adds sparkles (uniform m); fixed underline (our CSS had overridden its absolute position); v1.7.1.
Open: none.

## 2026-12-10 — Review label = Moves style
Done: removed label shimmer; label inherits chess.com tab text style; fallback glow yellow; v1.7.2.

## 2026-12-10 — Silent board jumps
Done: muted multi-move jumps + single final sound; verified with audio counter on chess.com (Start→End 56→1 sound); v1.7.3.

## 2026-12-10 — Eval bar
Done: eval bar in chess.com eval slot (flip-aware, animates, yields to chess.com own bar); verified live (+0.7, -3.4, flipped); v1.8.0.

## 2026-12-10 — README refresh + SEO
Done: hero screenshot of the extension on chess.com (anonymised), landing page docs/index.html, social card, sitemap, Pages enabled, repo description/homepage updated.

## 2026-12-11 — Speed + owl coach
Done: parallel engine pool (3x faster), owl mascot with 7 moods and summary greeting; v1.9.0.

## 2026-12-11 — Owl voice
Done: speaker toggle, local TTS, SAN-to-words, talking beak; v1.10.0.

## 2026-12-11 — Voice removed
Done: Kokoro benchmarked and rejected (too slow on CPU, 326 MB for GPU); removed v1.10.0 voice; v1.11.0.

## 2026-12-11 — Animated owl
Done: user generated 7 owl mood clips in ElevenLabs (green screen); keyed to transparent animated WebP, wired into setOwl, tested all moods in the panel; v1.12.0.
