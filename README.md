<div align="center">

<img src="assets/icon.png" width="96" alt="Free Game Review icon">

# Free Game Review for Chess.com

**Full chess game review on chess.com — for free, with no subscription.**
Accuracy, Brilliant / Great / Best / Blunder / Miss move labels, eval graph and best moves,
powered by **Stockfish 19** (the same Stockfish 19 Lite engine chess.com uses for analysis) running locally in your browser.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-81b64c.svg)](LICENSE)
[![Chrome Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4.svg?logo=googlechrome&logoColor=white)](chess-review-ext/manifest.json)
[![Engine: Stockfish 19](https://img.shields.io/badge/Engine-Stockfish%2019-262522.svg)](https://stockfishchess.org/)
[![Privacy: 100% local](https://img.shields.io/badge/Privacy-100%25%20local-81b64c.svg)](PRIVACY.md)

[Install](#install) · [Features](#features) · [How it works](#how-it-works) · [FAQ](#faq) · [Changelog](CHANGELOG.md)

</div>

---

Hit the daily limit on chess.com's Game Review? This extension adds its own **Review** tab to the
chess.com game page and reviews the whole game right there. It's unlimited, private, and works on every finished game.

<p align="center">
  <img src="assets/on-chesscom.jpg" width="900" alt="Free Game Review running inside chess.com: a Review tab next to Moves, Info and Openings, the review panel with accuracy and move classifications, a blunder icon and best-move arrow on chess.com's board, and an eval bar beside the board">
  <br><sub>It looks like part of chess.com: the <b>Review</b> tab, the move icon and arrow on the board, and the eval bar on the left are all added by the extension.</sub>
</p>

<p align="center"><b>🌐 <a href="https://azizbektolibov.github.io/free-chess-game-review/">Website</a></b> · <b>⬇️ <a href="../../releases/latest">Download the latest release</a></b></p>

## Features

| | |
|---|---|
| ♟️ **Looks native on chess.com** | A **Review** tab inside Analysis, next to Moves / Info / Openings, styled like chess.com's own tabs (with a subtle animated glow), plus a **★ Free Review** button under the Game Review button. |
| 🎯 **Accuracy score** | Accuracy for both players, based on how much winning chance each move gave away. |
| 🏷️ **Move classifications** | Brilliant `!!`, Great `!`, Best, Excellent, Good, Book, Inaccuracy `?!`, Mistake `?`, Miss, Blunder `??`, Forced. Click any count to jump to those moves. |
| 🔁 **Synced with chess.com's board** | Stepping through the review moves chess.com's own board and shows the move icon and a best-move arrow on it. Clicking moves on chess.com's board moves the review too. |
| 📊 **Eval bar** | A chess.com-style white/black bar right beside chess.com's board, moving as you step through the review. |
| 📈 **Eval graph** | Click anywhere on it to jump to that moment of the game. |
| 💡 **Explanations in plain words** | "This permits e5, forking the bishop on d6 and the knight on f6. Qxd4 was the move, winning a pawn." Explains hanging pieces, forks, attacks, mates and missed chances, plus the engine's best line. |
| ⏭️ **Next mistake** | Jump straight to your next inaccuracy, mistake, miss or blunder. |
| 🔒 **Private & unlimited** | Stockfish runs on your computer (WebAssembly). No servers, no accounts, no tracking. |
| ⚡ **Fast** | A few seconds per game: several Stockfish copies analyse different moves at the same time. Results are cached, so re-opening a game is instant. |
| 🦉 **Owl coach** | A friendly owl in the coach bubble reacts to every move (happy, sparkly, worried, shocked) and greets you with a game summary: your accuracy, your best moment and the turning point. Turn on the 🔊 speaker to hear it read aloud, with moves spoken as words ("Bishop takes c6"). |
| 🔇 **Quiet jumps** | Jumping far through the game (start/end, the graph) plays one move sound, not dozens. |
| 📋 **Any PGN** | Click the toolbar icon to review any game by pasting its PGN (Lichess, OTB, books). |

## Install

**From a release (recommended)**

1. Download `free-game-review-vX.Y.Z.zip` from the [latest release](../../releases/latest) and unzip it.
2. Open `chrome://extensions` in Chrome (also works in Edge, Brave, Opera and other Chromium browsers).
3. Turn on **Developer mode** (top-right), click **Load unpacked**, and choose the unzipped folder (the one containing `manifest.json`).

**From source**

```bash
git clone https://github.com/AzizbekTolibov/free-chess-game-review.git
```
Then load the `chess-review-ext` folder with **Load unpacked** as above.

## How to use

1. Finish a game on chess.com, or open any finished game from your archive (`chess.com/game/live/…` or `/game/daily/…`).
2. Click the **Review** tab (next to Moves / Info / Openings, in the Analysis sidebar), or the green **★ Free Review** button.
3. Wait a few seconds for the analysis. Then:
   - click a number in the summary (e.g. the **1** next to *Great*) to jump to that move,
   - use **← / →**, the move list, the graph, or **Next mistake**,
   - watch chess.com's board follow along with move icons and best-move arrows.
4. Click **Moves**, **Info** or **Openings** to go back.

> **Fair play:** the extension refuses to analyze games that are still being played. It only works on finished games.

## How it works

```
chess.com game page
 ├─ content.js      reads the finished game's moves from chess.com (with your own session),
 │                  adds the Review tab and docks the review panel on the sidebar
 ├─ review panel    runs Stockfish 19 (WebAssembly) on every position, classifies moves,
 │  (iframe)        computes accuracy, draws the graph and move list
 └─ page-bridge.js  moves chess.com's board to the reviewed position and draws chess.com's
                    own move icon + best-move arrow on it
```

**Move classification** compares the engine's evaluation before and after each move, converted to
*win probability*:

| Label | Meaning |
|---|---|
| Best | The engine's top move |
| Excellent / Good | Lost under 2% / under 5% win chance |
| Inaccuracy / Mistake / Blunder | Lost 5–10% / 10–20% / over 20% win chance |
| Miss | Opponent just made an error and this move didn't punish it |
| Great | The only good move: the second-best option is much worse |
| Brilliant | A sound piece sacrifice that is also the best (or near-best) move |
| Book | Sound opening move in the first moves of the game |
| Forced | The only legal move |

Accuracy uses the widely used win-probability accuracy formula (popularised by Lichess). Numbers are close to,
but not identical to, chess.com's own review, which uses a proprietary model.

## FAQ

**Is it really free?**
Yes. It's open source (GPL-3.0) and runs entirely on your computer, so there's nothing to pay for.

**Does it send my games anywhere?**
No. Game data is read from chess.com in your own browser and analyzed locally. There are no servers, analytics or trackers.
See [PRIVACY.md](PRIVACY.md).

**Can it be used during a game?**
No. It checks that the game is finished and refuses otherwise. Using engine help during games breaks chess.com's fair-play rules.

**Why are the numbers different from chess.com's Game Review?**
chess.com uses its own proprietary model. This extension uses Stockfish 19 Lite (the same engine build chess.com's analysis board shows) but open, documented formulas, so results are close but not identical.

**Which browsers work?**
Chrome and other Chromium browsers (Edge, Brave, Opera, Arc, Vivaldi). Firefox isn't supported yet.

**chess.com changed its page and something broke.**
The review panel keeps working even if the chess.com integration (tab, board sync) breaks. Please [open an issue](../../issues/new/choose).

**Can I make it stronger?**
Use the **Depth** selector in the panel: 12 (fast), 14 (normal) or 16 (deep).

## Roadmap

- [x] Eval bar next to chess.com's board
- [ ] "Retry" mode: practise the position before each mistake
- [ ] Chrome Web Store listing
- [ ] Firefox support

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).
Developers and AI coding agents should start with [PROJECT.md](PROJECT.md) (architecture, conventions, test setup).

## Credits

- [Stockfish](https://stockfishchess.org/) via [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0)
- [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause)
- Chess piece images from Wikimedia Commons (CC BY-SA 3.0), used on the standalone page

## License

[GPL-3.0](LICENSE). Stockfish is GPL-3.0, so this project is too.

## Disclaimer

This is an independent, unofficial project. It is **not affiliated with, endorsed by, or sponsored by Chess.com**.
"Chess.com" is a trademark of its owner and is used here only to describe what the extension works with.
The extension relies on parts of chess.com's website that may change at any time.

<!--
Keywords: free chess.com game review, chess.com game review without premium, chess.com game review without subscription,
chess.com review limit, unlimited chess game review, free chess analysis chrome extension, stockfish chrome extension,
chess accuracy calculator, brilliant move finder, blunder checker, chess move classification, chess game analysis free,
stockfish 19 wasm, stockfish 19 lite, chess review extension, chess.com analysis extension
-->
