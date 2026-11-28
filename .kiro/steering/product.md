---
inclusion: always
---

# Product: Inkantation

Inkantation turns a photo of paper into a working app. Paper is where a lot of real data still lives (notebooks, shop ledgers, whiteboards, kids' drawings), and that data is otherwise dead.

## Pipeline (same for every app)

1. The user takes or uploads a photo of a paper sheet.
2. A vision model extracts the content into a fixed, app-specific schema.
3. Code validates the extraction. It never trusts model output.
4. Anything invalid or low-confidence is shown on a correction screen for the user to fix.
5. The app runs on the corrected, validated data.

## Apps

- **Haunted Maze** (kids and players): a maze drawn on a printed dot-grid sheet with `S` (start), `X` (exit), and `G` (ghost) marks becomes a playable game.
- **Ghost Ledger** (small shops in India): a page from a paper khata becomes a digital ledger with balances, totals, and overdue reminders. Unclear handwriting is highlighted for the shopkeeper.

## Principles

- **Model output is untrusted input.** Every accepted result must pass schema parsing and domain validation. Bad output must never crash the app.
- **The user has the final say.** Uncertain fields are surfaced, not silently guessed.
- **One skeleton, many paper types.** App-specific logic lives in a paper type. The skeleton stays generic.
- **Judges may not have paper.** Every app ships sample photos that work in one click.

## Visual style

Spooky ink-and-parchment: parchment backgrounds, ink-black strokes, muted reds and greens for accents. Keep it readable: contrast must meet WCAG AA for body text.
