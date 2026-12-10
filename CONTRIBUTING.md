# Contributing

Thanks for helping improve Free Game Review!

## Reporting bugs
Open an issue using the **Bug report** template. Please include:
- browser and version,
- a link to the chess.com game (finished games only) or its PGN,
- what you expected vs. what happened, and a screenshot if possible.

A label you disagree with (e.g. "this isn't a blunder") counts as a bug report too. Include the game and the move.

## Development setup
No build step and no dependencies to install.

1. Clone the repo and load `chess-review-ext/` in `chrome://extensions` (Developer mode → **Load unpacked**).
2. After editing, click the reload icon on the extension and refresh the chess.com tab.
3. To work on the panel UI without chess.com: `node tools/serve.js`, then open
   `http://localhost:8765/review.html?embed=1` and load the test game from [PROJECT.md](PROJECT.md#test-payload-morphy-vs-duke-karl--count-isouard-paris-1858--the-opera-game-public-domain).

Read [PROJECT.md](PROJECT.md) for the architecture, file map and conventions, and
[docs/DECISIONS.md](docs/DECISIONS.md) for why things are the way they are.

## Pull requests
- Keep PRs focused on one change, and describe what you tested.
- Follow the conventions in PROJECT.md (chess.com-style UI tokens, no copied chess.com assets).
- If you change classification thresholds or the engine loop, explain why and add an entry to `docs/DECISIONS.md`.
- **Do not remove or weaken the unfinished-game (fair-play) guard.** PRs that enable analysis of games in progress will not be accepted.

## License
By contributing you agree that your contributions are licensed under GPL-3.0.
