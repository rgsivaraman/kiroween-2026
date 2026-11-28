---
inclusion: fileMatch
fileMatchPattern: "**/*.test.ts"
---

# Testing

Model output can't be trusted, so the tests prove that the code handles any output safely. Property-based tests with fast-check are the main tool.

## Required properties for every paper type

1. **No crash on garbage.** For any JSON value (`fc.jsonValue()`), parsing plus `validate` returns a result and never throws.
2. **Accepted means valid.** If `validate` returns a `value` with no `error` issues, every domain invariant holds for that value.
3. **Round trip.** A valid value serialized to raw form and validated again yields the same value.

## Domain properties

- **Maze:** every accepted maze has a path from `S` to `X` (checked with BFS). Exactly one `S` and at least one `X`. Ghosts are never placed on walls.
- **Ledger:** for every accepted page, each customer's balance equals the sum of their entries, and the page total equals the sum of balances. Amounts are integers in paise, never floats.

## Conventions

- Property tests live in `*.property.test.ts`. Use at least 500 runs for validators.
- When a property test finds a failure, add the shrunk counterexample as a regular unit test so it stays covered.
- Extraction accuracy tests run against `samples/` using the provider set by `VISION_PROVIDER`. With `mock`, they check the pipeline only.
