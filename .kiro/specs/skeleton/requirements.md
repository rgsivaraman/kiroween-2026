# Requirements: Inkantation skeleton

## Introduction

The skeleton is the shared paper-to-app pipeline. It takes a photo, sends it to a vision model with a paper-type-specific prompt and schema, validates the result, lets the user correct it, and hands validated data to an app. It knows nothing about mazes or ledgers. Those are paper types that plug into it.

Out of scope for this spec: the maze game, the ledger app, the "new paper type" hook, the nightly accuracy bot, and packaging as a Kiro power. Each gets its own spec.

## Glossary

- **Paper type:** a plug-in that defines the schema, prompt, validator, and correction view for one kind of paper.
- **Raw extraction:** the JSON returned by the vision model, before validation.
- **Issue:** a problem found during validation. Severity `error` blocks acceptance; `uncertain` asks the user to confirm.
- **Accepted result:** a validated value with no `error` issues, confirmed by the user.

## Requirements

### Requirement 1: Paper type contract

**User story:** As a developer, I want a single typed contract for paper types, so that adding a new kind of paper doesn't require changes to the skeleton.

#### Acceptance criteria

1. THE skeleton SHALL define a headless `PaperType<Raw, Valid>` interface with `id`, `name`, `rawSchema`, `prompt`, `validate`, and `emptyTemplate`, and a `PaperTypeWithView<Raw, Valid>` that adds `CorrectionView`. Sample photos SHALL be found by convention in `samples/<id>/`.
2. THE skeleton SHALL generate the JSON Schema sent to the model from `rawSchema`.
3. WHEN a paper type is registered with an `id` already in use, THE registry SHALL throw at startup.
4. THE skeleton SHALL NOT import from any app package.

### Requirement 2: Photo capture

**User story:** As a user, I want to snap or upload a photo of my paper, so that I can turn it into an app.

#### Acceptance criteria

1. WHEN the user is on a mobile browser, THE capture screen SHALL offer the rear camera through a file input with `capture="environment"`.
2. THE capture screen SHALL accept JPEG, PNG, and WebP files.
3. WHEN an image is selected, THE client SHALL downscale it so the long edge is at most 1600 px and re-encode it as JPEG before upload.
4. THE capture screen SHALL list the paper type's sample photos, and WHEN the user picks one, THE app SHALL run the same pipeline on it.

### Requirement 3: Extraction endpoint

**User story:** As a user, I want my photo read by AI within seconds, so that the demo feels instant.

#### Acceptance criteria

1. THE server SHALL expose `POST /api/extract/:paperTypeId` that accepts one image.
2. WHEN `paperTypeId` is not registered, THE server SHALL respond 404.
3. WHEN the image exceeds 5 MB or has a MIME type outside the allow-list, THE server SHALL respond 413 or 415 without calling the model.
4. THE server SHALL call the vision provider with the paper type's prompt, the generated JSON Schema, and the image.
5. WHEN the provider does not respond within 30 seconds, THE server SHALL abort the call and respond 504.
6. THE server SHALL respond with an `ExtractionResult` containing `status` (`ok`, `needs_review`, or `rejected`), the raw extraction, the validated value if any, and the list of issues.

### Requirement 4: Untrusted output handling

**User story:** As a developer, I want bad model output to be caught by code, so that the app never crashes or runs on wrong data.

#### Acceptance criteria

1. THE pipeline SHALL parse model output with `rawSchema` before calling `validate`.
2. WHEN the model returns text that is not valid JSON, or JSON that fails `rawSchema`, THE pipeline SHALL return `status: "rejected"` with an issue that describes the failure.
3. WHEN `validate` returns any `error` issue, THE pipeline SHALL return `status: "needs_review"` and no validated value.
4. WHEN `validate` returns only `uncertain` issues, THE pipeline SHALL return `status: "needs_review"` with the validated value.
5. WHEN there are no issues, THE pipeline SHALL return `status: "ok"`.
6. FOR ANY input (including arbitrary JSON and arbitrary strings), THE pipeline SHALL return an `ExtractionResult` and SHALL NOT throw.

### Requirement 5: Correction screen

**User story:** As a user, I want to see and fix what the AI got wrong, so that I trust the result.

#### Acceptance criteria

1. WHEN the status is `needs_review` or `rejected`, THE client SHALL show the paper type's `CorrectionView` next to the original photo.
2. THE correction screen SHALL highlight every field that has an issue and show the issue message.
3. WHEN the user edits a field, THE client SHALL re-run `validate` locally and update the issues without a server call.
4. WHILE any `error` issue remains, THE "Bring it to life" button SHALL be disabled.
5. WHEN the status is `rejected`, THE screen SHALL offer to retake the photo and to start from an empty template.

### Requirement 6: Vision providers

**User story:** As the operator, I want to switch vision providers with one setting, so that I'm not locked to one vendor.

#### Acceptance criteria

1. THE skeleton SHALL define a `VisionProvider` interface with one method that takes an image, a prompt, and a JSON Schema and returns raw text.
2. THE server SHALL select the provider from the `VISION_PROVIDER` env var.
3. THE skeleton SHALL include a `mock` provider that returns the matching `.expected.json` fixture for a sample image.
4. WHEN `VISION_PROVIDER` names a real provider and its API key env var is missing, THE server SHALL fail at startup with a clear message.

### Requirement 7: Abuse protection

**User story:** As the operator, I want the public demo to be safe to share with judges, so that my API bill and key stay protected.

#### Acceptance criteria

1. THE server SHALL limit each client IP to a configurable number of extractions per hour (default 20).
2. THE server SHALL stop calling the provider after a configurable global daily cap (default 500) and respond 429.
3. WHEN the limit is hit, THE client SHALL tell the user they can still try the sample photos, which are served by the mock provider.
4. THE server SHALL NOT send API keys to the client or write them, or image bytes, to logs.
