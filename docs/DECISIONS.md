# Decisions

## 2026-12-10 — Run Stockfish locally instead of scraping chessitup.com
Decision: Bundle Stockfish 17.1 lite (WASM, single-thread) in the extension.
Why: Unlimited, private, no dependency on a third-party site; ~15 s per game at depth 16.
Rejected: Automating chessitup.com (fragile, slow, depends on their site).

## 2026-12-10 — Get moves from chess.com's callback endpoint
Decision: content.js fetches `/callback/{live|daily}/game/<id>` and decodes TCN moves.
Why: Instant and exact, works with the user's session. Public API can lag and needs month lookup.
Rejected: Scraping the move list DOM (fragile).

## 2026-12-10 — Panel is an extension page in an iframe drawer
Decision: review.html runs inside an iframe on chess.com.
Why: Extension pages can use ES modules, Web Workers and WASM; isolated from chess.com's CSS.
Rejected: Injecting UI directly into chess.com's DOM (style clashes, CSP for workers).

## 2026-12-10 — Classification by win-% loss
Decision: Lichess win-% formula; loss <2 Excellent, <5 Good, <10 Inaccuracy, <20 Mistake, else Blunder; Best = engine top move; Great = only good move (gap ≥20%); Brilliant = sound sacrifice; Miss = failed to punish opponent's mistake; Book = first 10 plies near-equal.
Update: Miss rule refined below ("Miss covers failing to punish").
Why: Close to chess.com's categories without their proprietary model.
Rejected: Raw centipawn thresholds (bad at extreme evals).

## 2026-12-10 — "Miss" covers failing to punish, even big swings (replaces part of the rule above)
Decision: A move becomes Miss (instead of Inaccuracy/Mistake/Blunder) when the opponent's previous move lost ≥10% win chance, the mover was clearly better (≥60% win chance) because of it, and after the move the mover is no worse than before the opponent's error (−15% slack).
Why: User reported too many false blunders. In the test game, 3 of White's 5 "blunders" were just not taking a gift (repeatedly missing a fork); chess.com calls those Miss. The ≥60% condition stops moves that re-allow a threat (real blunders) from becoming Miss.
Rejected: Flattening the win-% curve for low ratings (would also downgrade genuine piece-hanging blunders); raising the blunder threshold (same problem).

## 2026-12-10 — Sync chess.com's board via its own API
Decision: page-bridge.js (MAIN world) drives `wc-chess-board.game` and uses its native effect icons/arrows.
Why: Shows reviews on the real board with chess.com's own icons; also lets board moves drive the panel.
Rejected: Drawing our own overlay over the canvas (alignment and flip issues).

## 2026-12-10 — Match chess.com's sidebar look; hide our board when embedded
Decision: Restyle the panel with chess.com's sidebar tokens; in embedded mode remove the panel's own board/eval bar (chess.com's board shows it) and dock the panel over chess.com's sidebar.
Why: User asked for the UI to match chess.com; duplicate board wastes space once sync exists.
Rejected: Copying chess.com's images/fonts (not ours to redistribute) — we draw our own icons.

## 2026-12-10 — Inline launch button + panel docked over the sidebar
Decision: Insert "★ Free Review" directly after chess.com's Game Review link (re-checked every 700 ms because chess.com re-renders), and position the panel exactly over `.board-layout-sidebar` (re-measured on resize/scroll/500 ms). Fallbacks: floating button, right-hand drawer.
Why: Feels like part of chess.com; the sidebar is 500 px, which fits the panel.
Rejected: Replacing/hijacking chess.com's own Game Review button (confusing, more fragile).

## 2026-12-10 — "Review" tab in chess.com's sidebar tab bar
Decision: Clone one of chess.com's inactive tabs (so it inherits their styling), relabel it "Review" with our star icon, append it to `.tabs-component`. Clicking it shows the panel docked under the tab bar; our tab gets `tabs-active` and CSS dims chess.com's active tab (we never touch their React-managed classes). Clicking any chess.com tab closes our panel. Re-inserted every 700 ms if chess.com re-renders.
Why: User asked for it; it's the most native-feeling entry point.
Rejected: Toggling chess.com's own tab classes (React would overwrite them / could desync its state); building a tab from scratch (style drift).

## 2026-12-10 — Finished games only (fair-play guard)
Decision: content.js refuses to analyze when chess.com's `game.isFinished !== true`.
Why: Publishing publicly; engine help during games is cheating on chess.com. Must never be removed (also stated in CONTRIBUTING).
Rejected: Hiding the UI during games only (the guard on the data path is what matters).

## 2026-12-10 — Public release: GPL-3.0, generic repo name, no personal contact
Decision: License GPL-3.0; repo name `free-chess-game-review` (no trademark in the repo name; "for Chess.com" only in descriptive text + disclaimer); support via GitHub Issues instead of personal email; README screenshots use the public-domain Opera Game (1858) instead of real users' games.
Why: Stockfish is GPL-3.0 so the bundle must be too; avoids trademark confusion; avoids spam and exposing private data; real games would expose other players' usernames.
Rejected: MIT (incompatible with bundled GPL Stockfish); personal email in README.

## 2026-12-10 — Review tab lives in the Moves / Info / Openings row
Decision: Insert our tab into `.underlined-tabs-component` (inside Analysis) instead of the top tab bar; panel docks under that row; switching to New Game / Games / Players closes the review.
Why: User request — review belongs with the analysis views, not as a top-level section.
Rejected: Keeping it in the top bar.

## 2026-12-10 — Upgrade to Stockfish 19 Lite, normal depth 14
Decision: Bundle stockfish.js 19.0.1 `lite-single` (reports "Stockfish 19 Lite WASM", same as chess.com's analysis label). Depth presets 12 / 14 (default) / 16. Cache key and depth pref include an engine tag (`sf19`, `fgrDepth19`).
Why: User asked to match chess.com's engine. Benchmark on the Opera Game (33 positions, MultiPV 2): SF17.1 d16 6.0 s; SF19 d12 1.8 s, d13 3.3 s, d14 9.0 s, d16 ~6× slower than 17.1 d16 in tactical positions (SF19 searches each depth more thoroughly). d14 gives ~10 s full review, similar to before.
Rejected: SF19 full net (~94 MB, too big/slow to load); keeping depth 16 as normal (~45 s per game); multi-thread build (needs cross-origin isolation headers).

## 2026-12-10 — Rule-based move explanations (explain.js)
Decision: Generate explanations from the engine's best reply/best move plus chess.js facts (attackers, captures, settled material along the PV, mate scores). Sentence omits the classification word because the title already says it.
Why: User wanted chessitup-style explanations; rules stay local, instant and never claim something the position doesn't show.
Rejected: An LLM/API (needs a server and keys, breaks "100% local"); long engine lines only (not understandable for beginners).

## 2026-12-10 — Animated Review tab (WebGL shader)
Decision: tab-fx.js draws a fragment shader (domain-warped noise aurora in chess.com green/teal, sparkles, sweep, bottom glow) on a canvas inside our cloned tab; CSS shimmer on the label.
Why: User wanted the tab to stand out with something animated. Kept cheap: CSS-pixel canvas (~125×56), 30 fps cap, paused off-screen/hidden tab, GL context freed when chess.com re-renders, reduced-motion = still frame, CSS gradient fallback without WebGL.
Rejected: Full-res DPR canvas (needless GPU cost); CSS-only gradient (not "shader"-level look).
Update 2026-12-10: palette changed to yellow/gold; active state now more animated (not calmer) per user.

## 2026-12-10 — Silent long jumps on chess.com's board
Decision: page-bridge mutes the board (`setOptions({playSounds:false})`) for jumps >1 move, lands one move short, restores the user's setting after 60 ms and steps the final move (one sound). Removed the DOM move-node click.
Why: Each moveForward plays a sound (measured: 10 steps = 10 sounds); the old click+step fallback raced and stepped the whole way with sound. Measured after fix: Start→End 1 sound, End→Start 0.
Rejected: Muting the whole page/audio (affects other chess.com sounds); keeping the DOM click (async → race).

## 2026-12-10 — Eval bar in chess.com's own eval slot
Decision: Render our bar inside chess.com's existing (empty) `#board-layout-evaluation` slot from page-bridge (MAIN world, so it can read `flipped`). Fill = White win % (same formula as accuracy), number on the better side, as chess.com does.
Why: User asked for chess.com's eval bar; using chess.com's slot gives exact placement without layout hacks.
Rejected: Absolutely-positioned overlay next to the board (breaks on resize/layout changes); linear cp scale (win % reads better and matches our graph).

## 2026-12-10 — GitHub Pages landing page for search
Decision: Serve a single static landing page from `/docs` (GitHub Pages) with a search-focused title, meta description, Open Graph card, JSON-LD (SoftwareApplication + FAQPage) and a sitemap; README screenshots use anonymised "You / Opponent" names.
Why: GitHub repo pages rank poorly for phrases like "free chess.com game review"; a fast page with structured data and FAQ answers is what Google (and AI search) index well.
Rejected: Separate gh-pages branch (more to maintain); a custom domain (costs money; can be added later).

## 2026-12-11 — Parallel engine pool
Decision: Run up to 6 single-threaded Stockfish 19 Lite workers (cores − 1) on different positions at once, Hash 16 MB each.
Why: chessrank.org does the same and is ~3× faster; multi-threaded Stockfish needs cross-origin isolation (SharedArrayBuffer), which an iframe on chess.com can't get. Measured 14.4 s → 4.7 s.
Trade-off: no shared hash between consecutive positions, so evals (and accuracy) can differ slightly from the sequential run; both are equally valid at the same depth.

## 2026-12-11 — Owl coach mascot
Decision: An original owl-with-glasses mascot (user's pick over pawn/knight), inline SVG with CSS-driven moods, plus a summary greeting.
Why: Adds personality like chessrank's king coach while staying clearly different; inline SVG = no extra files, crisp at any size.

## 2026-12-11 — Owl voice via on-device speech only
Decision: Use Chrome's speechSynthesis with `localService` voices only; off by default, toggled by a speaker button.
Why: No audio files or servers; online "Google" voices would send the spoken text to Google and break the 100%-local promise. Off by default because talking unexpectedly is annoying, and Chrome needs a click in the panel before it allows speech anyway.

## 2026-12-11 — Owl voice removed
Decision: Remove the voice entirely (no speaker button).
Why: Browser on-device voices sound robotic. Kokoro (on-device neural TTS) was benchmarked: the 88 MB q8 model runs 2.6x slower than real time on CPU in the panel; real-time quality needs the 326 MB fp32 model on WebGPU inside a cross-origin-isolated offscreen page. A cloud TTS (what chessrank.org uses via its own /api/coach-voice) needs a paid server and breaks the 100%-local promise. User decided: no voice.

## 2026-12-11 — Animated owl from AI video (v1.12.0)
Decision: Replace the SVG owl with 7 looping clips generated in ElevenLabs (image-to-video on a #00FF00 green screen), chroma-keyed locally into transparent animated WebP (180x156 = 2x display, 12 fps, ~270 KB each, ~2 MB total) and bundled in the extension.
Why: The user wanted a much nicer mascot. Animated WebP plays in an <img> with real transparency, needs no video element or JS player, and stays local. Shown slightly larger (90x78) because the clips include wing room for the "wow" flap.
Rejected: transparent WebM (no ffmpeg on the PC; WebP gave clean edges and similar size); loading clips from a server (breaks the 100%-local promise); committing the 25 MB raw clips (kept locally in `owl-mascot/`, gitignored).
