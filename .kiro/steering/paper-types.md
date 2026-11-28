---
inclusion: always
---

# Adding a new paper type

A paper type is everything app-specific about turning one kind of paper into data. The skeleton handles photos, the vision call, rate limits, samples, and the correction screen. A paper type supplies the rest.

## The contract

A paper type has two parts, both typed in `skeleton/src/core/types.ts`:

- `PaperType<Raw, Valid>`: headless. The server imports only this, so it must not import React.
- `PaperTypeWithView<Raw, Valid>`: the same object plus `CorrectionView`. The browser imports this.

| Field | Purpose |
|---|---|
| `id` | Lowercase, digits, dashes, e.g. `maze`. Used in `/api/extract/:paperTypeId` and `samples/<id>/` |
| `name` | Display name |
| `rawSchema` | zod schema for what the model returns. Include a `confidence` number (0 to 1) on fields that are hard to read |
| `prompt` | Instructions for the vision model: the paper, its marks, and what each field means. Don't restate the schema; the skeleton attaches the generated JSON Schema and shared rules |
| `validate(raw)` | Domain checks on schema-valid data. Returns `{ value?: Valid, issues: Issue[] }`. Pure and deterministic |
| `emptyTemplate()` | Blank `Raw` for when the user fills the sheet in by hand. Must pass `rawSchema` |
| `CorrectionView` | React component with props `{ value, issues, onChange }`. Shows the data, highlights issues, lets the user edit |

`Issue` has `path` (field path into the raw data, e.g. `["rows", 3, 7]`), `severity` (`error` blocks acceptance, `uncertain` asks the user to confirm), and a human-readable `message`.

## Schema rules (checked at startup by `createRegistry`)

- The root is a `z.object`.
- Every property is required. Use `.nullable()` instead of `.optional()`. OpenAI's strict mode requires this.
- Prefer flat structures and arrays of strings or small objects. Models extract these more reliably.
- `min`, `max`, `regex`, and similar checks are fine. They are left out of the schema sent to the model but still enforced when parsing.

## Steps

1. Create `<app>/src/paper-type/` with `schema.ts`, `prompt.ts`, `validate.ts`, `index.ts` (exports the headless `PaperType`), and `view.tsx` (exports the `PaperTypeWithView`).
2. Write `rawSchema` first.
3. Write `validate`. List every invariant the app depends on (for example "the maze is solvable") and check each one.
4. Write property tests in `validate.property.test.ts` (see `testing.md`).
5. Add at least two sample photos in `samples/<id>/`, each with a sibling `<name>.expected.json` holding the exact model output expected for it.
6. Register the headless paper type in `server/src/paper-types.ts`.
7. In the app, render `<PaperApp paperType={...WithView} api={createApiClient()}>{(value) => <YourApp data={value} />}</PaperApp>` from `@inkantation/skeleton/ui`.

Use `issuesAt`, `issueClass`, and `IssueNote` from `@inkantation/skeleton/ui` in the `CorrectionView` to highlight fields consistently.

## Rules

- Never trust the model. Any value the app relies on must be checked in `validate`.
- Prefer flagging over guessing. If a value is ambiguous, emit an `uncertain` issue and let the user decide.
- Keep `validate` deterministic so property tests can shrink failures.
