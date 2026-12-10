# Privacy Policy

_Last updated: 2026-12-10_

Free Game Review for Chess.com is built to be private by design.

## What the extension accesses
- **The chess.com game you choose to review.** When you click **Review** / **★ Free Review**, the extension
  reads that finished game's moves and player names from chess.com, inside your own browser, using your
  existing chess.com session. It only does this when you ask for a review.
- **chess.com's board on the game page**, to show the reviewed position, move icons and best-move arrows.

## What it stores
- Engine evaluations of games you reviewed, your preferred analysis depth and whether the owl voice is on, in your browser's
  local extension storage (`chrome.storage.local`). This makes re-opening a review instant.
  Removing the extension deletes this data.

## What it does NOT do
- It does not send any data to any server. All analysis runs locally with Stockfish (WebAssembly).
- No analytics, tracking, advertising, cookies or third-party services.
- It does not read your chess.com password, messages, payment details or anything outside game pages.
- It does not analyze games that are still in progress.
- The optional owl voice (off by default) uses only text-to-speech voices installed on your computer. It never uses online voices, so nothing it reads aloud leaves your device.

## Permissions
| Permission | Why |
|---|---|
| `storage` | Cache reviews and remember the depth setting, locally |
| Runs on `https://www.chess.com/*` | Add the Review tab/panel to game pages and read the game you choose to review |

## Contact
Questions about privacy: please open an issue in this repository.
