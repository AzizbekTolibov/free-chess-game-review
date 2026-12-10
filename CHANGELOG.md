# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.12.0] — 2026-12-11
### Changed
- **New animated owl**: the simple drawn owl is replaced by a hand-animated cartoon owl with round glasses. Each mood (thinking, idle, happy, wow, puzzled, worried, shocked) is its own short looping animation with a transparent background, made from AI-generated clips. All 7 are bundled in the extension (about 2 MB), so nothing loads from the internet. With reduced motion on, the owl stays still.

## [1.11.0] — 2026-12-11
### Removed
- The owl voice. Browser voices sounded robotic, and a natural AI voice would need either a paid server or a very large download. The owl keeps its faces and summary greeting.

## [1.10.0] — 2026-12-11
### Added
- **Owl voice** 🔊: a speaker button in the panel header lets the owl read its messages aloud (game summary and each move's explanation), with its beak moving as it talks. Moves are spoken as words ("Bxc6+" becomes "Bishop takes c6, check"). Off by default and remembered. Uses only on-device voices (e.g. Microsoft Zira on Windows), so nothing is sent online.

## [1.9.0] — 2026-12-11
### Added
- **Owl coach**: a friendly owl next to the coach bubble reacts to each move (happy on Best, sparkly on Brilliant/Great, puzzled on Inaccuracy, worried on Mistake/Miss, shocked on Blunder, thinking while analysing). When the review is ready it greets you with a summary: result, your accuracy, your highlight and your turning point. Stays still if your system asks for reduced motion.
### Changed
- **About 3× faster analysis**: several single-threaded Stockfish 19 copies (up to 6, one CPU core left free) analyse different positions at the same time. A 56-move game went from 14.4 s to 4.7 s on a 12-core PC.

## [1.8.0] — 2026-12-10
### Added
- **Eval bar** next to chess.com's board, in the same spot and style as chess.com's own: white/black fill by winning chances, the score on the better side (e.g. 0.7, M3, 1-0), smooth animation as you step through the review, follows board flips. Steps aside if chess.com shows its own bar there.

## [1.7.3] — 2026-12-10
### Fixed
- Jumping far on chess.com's board (e.g. clicking the start or end of the graph) no longer plays a burst of dozens of move sounds at once. Long jumps are silent and you hear just one sound for the move you land on. Your chess.com sound setting is respected.

## [1.7.2] — 2026-12-10
### Changed
- The Review tab label uses the same text style as Moves / Info / Openings (shimmer removed); the shader stays behind it.

## [1.7.1] — 2026-12-10
### Changed
- Review tab effect is now **yellow/gold** (was green).
- While the review is open the effect gets livelier: ~2.4× faster flow, more sparkles, faster ripple on the bottom glow.
### Fixed
- The active Review tab now shows the same white underline as chess.com's other tabs.

## [1.7.0] — 2026-12-10
### Added
- Animated **Review** tab: a small WebGL shader with flowing green/teal aurora, twinkling sparkles, a light sweep and a glowing bottom edge, plus a shimmer on the label. Brighter on hover, calmer while the review is open. Runs at 30 fps, pauses when not visible, and stays still if your system asks for reduced motion.

## [1.6.0] — 2026-12-10
### Added
- **Move explanations in plain words** in the coach bubble, e.g. "This permits a6, attacking the bishop on b5 with a pawn. d5 was the move." Covers hanging pieces, forks, attacks, material lost, forced mates, missed chances, recaptures and development. Moves and pieces are shown as chips; the engine line sits underneath.

## [1.5.0] — 2026-12-10
### Changed
- Engine upgraded to **Stockfish 19 Lite**, the same engine build chess.com's analysis board uses (was 17.1). The extension is also ~5 MB smaller.
- Depth presets re-tuned for Stockfish 19: 12 fast · **14 normal** · 16 deep. Stockfish 19 searches each depth more thoroughly, so depth 14 matches the old depth-16 speed (~10 s per game).
- Saved reviews are tagged with the engine version, so old Stockfish 17.1 results are recalculated.

## [1.4.0] — 2026-12-10
### Changed
- The **Review** tab moved into the Analysis sidebar, next to Moves / Info / Openings. The review panel opens under that row.

## [1.3.0] — 2026-12-10 — First public release
### Added
- Fair-play guard: games that are still in progress are never analyzed.
- Privacy policy, contributing guide, issue templates.
### Changed
- "Miss" now covers failing to punish an opponent's error, even after a big swing. This reduces false "Blunder" labels.
- "Next mistake" and "Next" buttons are now the same size.
- Scrollbars match chess.com's thin dark style.

## [1.2.0] — 2026-12-10
### Added
- **Review** tab in chess.com's sidebar tab bar (next to Analysis / New Game / Games / Players).

## [1.1.0] — 2026-12-10
### Added
- Two-way sync with chess.com's board: position, chess.com's native move icons, best-move arrow.
- Clickable classification counts (jump to / cycle through moves of that type).
- chess.com-style panel design, docked on chess.com's sidebar; **★ Free Review** button under Game Review.

## [1.0.0] — 2026-12-10
### Added
- Local Stockfish 17.1 (WebAssembly) game review: accuracy, move classifications, eval graph, best moves, move list.
- Loads games directly from chess.com game pages; standalone page for any PGN.
- Cached results; depth selector.
