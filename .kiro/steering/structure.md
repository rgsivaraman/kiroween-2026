---
inclusion: always
---

# Repository structure

```
skeleton/                 @inkantation/skeleton: generic, knows no app
  src/
    core/                 PaperType contract, registry, pipeline, JSON Schema generation, API types
    vision/               VisionProvider interface, one adapter file per provider, mock provider
    server/               Hono app, rate limiter, sample loader, startServer
    ui/                   PaperApp, PhotoCapture, CorrectionScreen, issue helpers, theme.css
    test-support/         Checklist paper type used only by skeleton tests
server/                   @inkantation/server: the deployable host. Registers app paper types
  src/paper-types.ts      The list of paper types the server serves
  src/main.ts             Entry point
app-maze/
  src/
    paper-type/           maze schema, prompt, validator (incl. solvability check), view
    game/                 canvas game loop, ghost AI
app-ledger/
  src/
    paper-type/           ledger schema, prompt, validator (incl. totals check), view
    ledger/               ledger views, overdue reminders
samples/
  <paper-type-id>/        sample photos plus <name>.expected.json for each
```

## Rules

- Apps depend on `skeleton`. `skeleton` never imports from an app. `server/` is where apps and the skeleton meet.
- Package entry points: `@inkantation/skeleton/core`, `/vision`, `/server`, `/ui`, `/ui/theme.css`. Server code must not import `/ui`.
- Tests sit next to the code they test as `*.test.ts(x)`. Property tests use the suffix `*.property.test.ts`. UI tests start with `// @vitest-environment jsdom`.
- Each sample photo `foo.jpg` has a sibling `foo.expected.json`.
