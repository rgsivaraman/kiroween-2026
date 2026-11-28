# Tasks: Inkantation skeleton

- [x] 1. Set up the workspace
  - Root `package.json` with npm workspaces `skeleton`, `server`, `app-*`.
  - Strict `tsconfig.base.json`, vitest, fast-check, zod v4.
  - `.gitignore` covering `node_modules`, `dist`, `.env`.
  - `.env.example` listing `VISION_PROVIDER`, provider key vars, rate-limit settings.
  - _Requirements: 1.4_

- [x] 2. Core types and registry
  - `Issue`, `ValidationResult`, `PaperType`, `PaperTypeWithView`, `ExtractionResult` in `skeleton/src/core/`.
  - Registry with duplicate-id, id format, schema compatibility, and empty-template checks.
  - JSON Schema generation from `rawSchema`.
  - Unit tests for the registry.
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 3. Pipeline
  - `runPipeline(paperType, rawText)` and `evaluate(paperType, value)` as described in the design.
  - Property tests: never throws on any JSON or string; status matches issue severities; round trip; misbehaving validators.
  - _Requirements: 4.1–4.6_

- [x] 4. Vision provider interface and mock provider
  - `VisionProvider` interface, selection by `VISION_PROVIDER`, missing-key startup error.
  - Mock provider that matches sample images by hash.
  - _Requirements: 6.1–6.4_

- [x] 5. Extraction server
  - Hono route `POST /api/extract/:paperTypeId` with 400, 404, 413, 415, 504, 502 handling.
  - Per-IP and global daily rate limits, sample fixture fallback.
  - Logging without keys or image bytes.
  - `server/` host package and `startServer`.
  - Integration tests with the mock provider and fake providers.
  - _Requirements: 3.1–3.6, 7.1, 7.2, 7.4_

- [x] 6. Real vision provider adapters
  - Gemini, OpenAI, and Anthropic adapters using each vendor's structured-output mode.
  - Tested against a stubbed `fetch`. Not yet run against a real API key.
  - _Requirements: 3.4, 6.1_

- [x] 7. Client: photo capture
  - `PhotoCapture` with camera and upload inputs, `prepareImage` downscale to 1600 px JPEG, and sample picker.
  - _Requirements: 2.1–2.4_

- [x] 8. Client: correction screen
  - `CorrectionScreen` with local re-validation, issue highlighting, disabled continue button while errors remain, retake and empty-template options.
  - `PaperApp` flow with a rate-limit message that points to sample photos.
  - _Requirements: 5.1–5.5, 7.3_

- [x] 9. Theme
  - Ink-and-parchment design tokens in `theme.css`, checked for WCAG AA contrast in `theme.test.ts`.
