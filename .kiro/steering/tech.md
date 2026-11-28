---
inclusion: always
---

# Tech stack

- **Language:** TypeScript (strict mode, `noUncheckedIndexedAccess`) everywhere. Source is run directly (tsx on the server, Vite in apps); there is no build step for the skeleton.
- **Packages:** npm workspaces: `skeleton`, `server`, and `app-*`.
- **Schemas:** zod v4. The zod schema is the single source of truth. The JSON Schema sent to the vision model is generated from it (`toModelJsonSchema`), never written by hand.
- **Server:** Hono on Node 22. One server serves every paper type at `POST /api/extract/:paperTypeId` (multipart, field `image`).
- **Frontend:** React 19 + Vite. The maze game renders on `<canvas>`.
- **Tests:** vitest for unit tests, fast-check for property-based tests, Testing Library + jsdom for UI. Run with `npx vitest --run` (never watch mode).

## Vision providers

Vision calls go through the `VisionProvider` interface in `skeleton/src/vision/`. Pick the implementation with the `VISION_PROVIDER` env var: `gemini`, `openai`, `anthropic`, or `mock` (the default). Each adapter calls the vendor's REST API with `fetch` and uses its structured-output mode:

| Provider | API | Structured output | Default model (override env var) |
|---|---|---|---|
| gemini | `generateContent` | `responseJsonSchema` | `gemini-3.8-flash` (`GEMINI_MODEL`) |
| openai | Responses API | `text.format` json_schema, strict | `gpt-6.2-astra` (`OPENAI_MODEL`) |
| anthropic | Messages API | `output_config.format` json_schema | `claude-sonnet-5-5` (`ANTHROPIC_MODEL`) |

The `mock` provider returns `samples/<id>/<name>.expected.json` for a sample image (matched by SHA-256) and is used by tests and offline demos.

Do not call a provider API from anywhere except its adapter file.

## Security rules

- API keys live only in server env vars (`.env`, never committed). The browser never sees a key. Gemini's key goes in a header, never the URL.
- The extract endpoint enforces: per-IP hourly limit, global daily cap, max image size (5 MB), and image type detected from magic bytes (JPEG, PNG, WebP), not from the client's Content-Type.
- Never log image bytes, API keys, or extracted content. Log paper type, provider, latency, and outcome. Logs also scrub known keys as a backstop.

## Commands

- Install: `npm install`
- Test all: `npx vitest --run`
- Typecheck: `npm run typecheck`
- Run the server: `npm run dev:server` (reads `.env` at the repo root)
