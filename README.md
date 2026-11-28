# Inkantation

Draw it on paper and it comes alive.

Inkantation turns a photo of paper into a working app. A vision model reads the photo into strict, schema-shaped data. The code validates that data, shows the user anything it is unsure about, and then runs a live app on the corrected result.

## Apps

| App | Paper | Result |
|---|---|---|
| `app-maze/` Haunted Maze | A maze drawn on a dot-grid sheet. `S` = start, `X` = exit, `G` = ghost | A playable canvas game with ghosts chasing the player |
| `app-ledger/` Ghost Ledger | A page from a paper khata (customer credit ledger) | A digital ledger with per-customer balances, totals, and overdue reminders |

## Layout

```
skeleton/     Shared paper-to-app pipeline: PaperType contract, vision providers,
              extraction server, validation, correction UI
app-maze/     Haunted Maze paper type and game
app-ledger/   Ghost Ledger paper type and ledger app
samples/      Sample photos so judges can try the apps without paper
.kiro/        Steering docs, specs, and hooks used to build and extend the project
```

## Status

The skeleton is built (see `.kiro/specs/skeleton/`). The maze and ledger apps are next.

## Running it

Requires Node 22.

```sh
npm install
cp .env.example .env      # set VISION_PROVIDER and its API key, or keep "mock"
npx vitest --run          # tests
npm run typecheck
npm run dev:server        # API on http://localhost:8787
```

`VISION_PROVIDER` can be `gemini`, `openai`, `anthropic`, or `mock`. The server refuses to start if the selected provider's key is missing.

## License

MIT
