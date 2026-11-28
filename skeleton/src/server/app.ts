import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { MAX_IMAGE_BYTES, type ApiErrorBody, type ApiErrorCode, type PaperTypeInfo, type SampleInfo } from "../core/api.ts";
import { runPipeline } from "../core/pipeline.ts";
import type { Registry } from "../core/registry.ts";
import { sha256Hex, sniffImageType } from "../vision/image.ts";
import { createFixtureIndex, type SampleFixture } from "../vision/mock.ts";
import { composePrompt } from "../vision/prompt.ts";
import { ProviderError, type VisionProvider } from "../vision/types.ts";
import { errorSummary, jsonLogger, withRedaction, type Logger } from "./logger.ts";
import type { RateLimiter } from "./rate-limit.ts";

export interface AppOptions {
  registry: Registry;
  provider: VisionProvider;
  samples: readonly SampleFixture[];
  limiter: RateLimiter;
  getClientIp: (c: Context) => string;
  logger?: Logger;
  timeoutMs?: number;
  maxImageBytes?: number;
  /** Values scrubbed from every log line, as a backstop to the adapters' own redaction. */
  secrets?: readonly string[];
}

/** Room for multipart boundaries and headers on top of the image itself. */
const MULTIPART_OVERHEAD = 64 * 1024;

class TimeoutError extends Error {}

function fail(c: Context, status: 400 | 404 | 413 | 415 | 429 | 500 | 502 | 504, error: ApiErrorCode, message: string, retryAfterSeconds?: number) {
  const body: ApiErrorBody = retryAfterSeconds === undefined ? { error, message } : { error, message, retryAfterSeconds };
  if (retryAfterSeconds !== undefined) c.header("Retry-After", String(retryAfterSeconds));
  return c.json(body, status);
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, ms);
  });
  try {
    // Race as well as abort, in case a provider ignores the signal.
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function createApp(options: AppOptions): Hono {
  const { registry, provider, limiter, getClientIp } = options;
  const logger = withRedaction(options.logger ?? jsonLogger, options.secrets ?? []);
  const timeoutMs = options.timeoutMs ?? 30_000;
  const maxImageBytes = options.maxImageBytes ?? MAX_IMAGE_BYTES;
  const fixtures = createFixtureIndex(options.samples);
  const tooLargeMessage = `The photo is larger than ${Math.round(maxImageBytes / 1024 / 1024)} MB.`;

  const app = new Hono();

  app.onError((error, c) => {
    logger.error("unhandled_error", { path: c.req.path, error: errorSummary(error) });
    return fail(c, 500, "internal_error", "Something went wrong on the server.");
  });

  app.get("/api/health", (c) => c.json({ ok: true, provider: provider.name }));

  app.get("/api/paper-types", (c) => {
    const list: PaperTypeInfo[] = registry.list().map(({ paperType }) => ({ id: paperType.id, name: paperType.name }));
    return c.json(list);
  });

  app.get("/api/paper-types/:paperTypeId/samples", (c) => {
    const paperTypeId = c.req.param("paperTypeId");
    if (!registry.get(paperTypeId)) return fail(c, 404, "unknown_paper_type", `There is no paper type called "${paperTypeId}".`);
    const list: SampleInfo[] = options.samples
      .filter((s) => s.paperTypeId === paperTypeId)
      .map((s) => ({ id: s.id, label: s.label, url: `/api/paper-types/${paperTypeId}/samples/${encodeURIComponent(s.id)}/image` }));
    return c.json(list);
  });

  app.get("/api/paper-types/:paperTypeId/samples/:sampleId/image", (c) => {
    const { paperTypeId, sampleId } = c.req.param();
    const sample = options.samples.find((s) => s.paperTypeId === paperTypeId && s.id === sampleId);
    if (!sample) return c.json({ error: "not_found", message: "No such sample." }, 404);
    return c.body(new Uint8Array(sample.bytes), 200, { "content-type": sample.mimeType, "cache-control": "public, max-age=3600" });
  });

  app.post(
    "/api/extract/:paperTypeId",
    // Checked before reading the body, so oversized uploads are cut off early.
    async (c, next) => {
      const paperTypeId = c.req.param("paperTypeId");
      if (!registry.get(paperTypeId)) return fail(c, 404, "unknown_paper_type", `There is no paper type called "${paperTypeId}".`);
      await next();
    },
    bodyLimit({ maxSize: maxImageBytes + MULTIPART_OVERHEAD, onError: (c) => fail(c, 413, "image_too_large", tooLargeMessage) }),
    async (c) => {
      const paperTypeId = c.req.param("paperTypeId");
      const { paperType, jsonSchema } = registry.get(paperTypeId)!;
      const started = Date.now();
      const log = (fields: Record<string, string | number | boolean | undefined>) =>
        logger.info("extract", { paperType: paperTypeId, latencyMs: Date.now() - started, ...fields });

      let form: Record<string, unknown>;
      try {
        form = await c.req.parseBody();
      } catch {
        return fail(c, 400, "missing_image", "Send the photo as multipart/form-data in a field named \"image\".");
      }
      const file = form.image;
      if (!(file instanceof File)) {
        return fail(c, 400, "missing_image", "Send the photo as multipart/form-data in a field named \"image\".");
      }
      if (file.size > maxImageBytes) {
        log({ httpStatus: 413 });
        return fail(c, 413, "image_too_large", tooLargeMessage);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const mimeType = sniffImageType(bytes);
      if (!mimeType) {
        log({ httpStatus: 415 });
        return fail(c, 415, "unsupported_image_type", "Use a JPEG, PNG, or WebP photo.");
      }

      const sample = fixtures.get(sha256Hex(bytes));
      const knownSample = sample?.paperTypeId === paperTypeId ? sample : undefined;

      // The mock provider costs nothing, so it isn't rate limited.
      if (provider.name !== "mock") {
        const decision = limiter.tryConsume(getClientIp(c));
        if (!decision.allowed) {
          if (knownSample) {
            // Judges can keep trying the sample photos after the limit is hit.
            const result = runPipeline(paperType, knownSample.expectedText, (e) => logger.error("validator_error", { paperType: paperTypeId, error: errorSummary(e) }));
            log({ provider: "sample-fallback", httpStatus: 200, status: result.status, sample: true });
            return c.json(result);
          }
          log({ provider: provider.name, httpStatus: 429, limit: decision.reason });
          return decision.reason === "daily"
            ? fail(c, 429, "daily_cap_reached", "The demo has used up today's AI budget. You can still try the sample photos.", decision.retryAfterSeconds)
            : fail(c, 429, "rate_limited", "You've reached the hourly limit. You can still try the sample photos.", decision.retryAfterSeconds);
        }
      }

      let text: string;
      try {
        text = await withTimeout(timeoutMs, (signal) =>
          provider.extract({ image: bytes, mimeType, prompt: composePrompt(paperType.prompt), jsonSchema, signal }),
        );
      } catch (error) {
        const timedOut = error instanceof TimeoutError || (error instanceof ProviderError && error.kind === "aborted");
        logger.error("provider_error", {
          paperType: paperTypeId,
          provider: provider.name,
          latencyMs: Date.now() - started,
          httpStatus: timedOut ? 504 : 502,
          kind: error instanceof ProviderError ? error.kind : "unknown",
          error: errorSummary(error),
        });
        return timedOut
          ? fail(c, 504, "provider_timeout", "The AI took too long to read the photo. Please try again.")
          : fail(c, 502, "provider_error", "The AI couldn't read the photo right now. Please try again.");
      }

      const result = runPipeline(paperType, text, (e) => logger.error("validator_error", { paperType: paperTypeId, error: errorSummary(e) }));
      log({ provider: provider.name, httpStatus: 200, status: result.status, issues: result.issues.length, sample: Boolean(knownSample) });
      return c.json(result);
    },
  );

  return app;
}
