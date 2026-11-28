import { describe, expect, it } from "vitest";
import { createRegistry } from "../core/registry.ts";
import { checklistPaperType } from "../test-support/checklist-paper-type.ts";
import { sha256Hex } from "../vision/image.ts";
import { createMockProvider, type SampleFixture } from "../vision/mock.ts";
import { ProviderError, type VisionProvider } from "../vision/types.ts";
import { createApp, type AppOptions } from "./app.ts";
import type { Logger } from "./logger.ts";
import { createRateLimiter } from "./rate-limit.ts";

const JPEG_HEADER = [0xff, 0xd8, 0xff, 0xe0];
const sampleBytes = new Uint8Array([...JPEG_HEADER, 1, 2, 3, 4]);
const sample: SampleFixture = {
  paperTypeId: "checklist",
  id: "groceries",
  label: "Groceries",
  fileName: "groceries.jpg",
  mimeType: "image/jpeg",
  bytes: sampleBytes,
  sha256: sha256Hex(sampleBytes),
  expectedText: JSON.stringify({ title: "Groceries", items: [{ text: "rice", checked: true, confidence: 0.95 }] }),
};
const otherPhoto = new Uint8Array([...JPEG_HEADER, 9, 9, 9]);
const SECRET = "sk-live-very-secret-key";

function recordingLogger() {
  const lines: string[] = [];
  const logger: Logger = {
    info: (event, fields) => lines.push(JSON.stringify({ event, ...fields })),
    error: (event, fields) => lines.push(JSON.stringify({ event, ...fields })),
  };
  return { logger, lines };
}

function makeApp(overrides: Partial<AppOptions> = {}) {
  const { logger, lines } = recordingLogger();
  const app = createApp({
    registry: createRegistry([checklistPaperType]),
    provider: createMockProvider([sample]),
    samples: [sample],
    limiter: createRateLimiter({ perHour: 100, dailyCap: 100 }),
    getClientIp: () => "203.0.113.7",
    logger,
    ...overrides,
  });
  return { app, lines };
}

function upload(bytes: Uint8Array<ArrayBuffer>, field = "image", type = "image/jpeg") {
  const form = new FormData();
  form.append(field, new File([bytes], "photo.jpg", { type }));
  return { method: "POST", body: form };
}

function provider(extract: VisionProvider["extract"], name = "fake"): VisionProvider {
  return { name, extract };
}

describe("POST /api/extract/:paperTypeId", () => {
  it("runs a sample photo end to end with the mock provider", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/extract/checklist", upload(sampleBytes));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ok",
      raw: JSON.parse(sample.expectedText),
      value: { title: "Groceries", items: [{ text: "rice", checked: true }] },
      issues: [],
    });
  });

  it("returns rejected for photos the mock provider doesn't know", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("rejected");
  });

  it("responds 404 for an unknown paper type", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/extract/nope", upload(sampleBytes));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("unknown_paper_type");
  });

  it("responds 400 when there is no image field", async () => {
    const { app } = makeApp();
    expect((await app.request("/api/extract/checklist", upload(sampleBytes, "photo"))).status).toBe(400);
    expect((await app.request("/api/extract/checklist", { method: "POST", body: "hi" })).status).toBe(400);
  });

  it("responds 413 for oversized images without calling the provider", async () => {
    let calls = 0;
    const { app } = makeApp({ maxImageBytes: 100, provider: provider(async () => (calls++, "{}")) });
    const res = await app.request("/api/extract/checklist", upload(new Uint8Array([...JPEG_HEADER, ...new Array(200).fill(0)])));
    expect(res.status).toBe(413);
    expect(calls).toBe(0);
  });

  it("responds 413 when the whole body is far too large", async () => {
    const { app } = makeApp({ maxImageBytes: 100 });
    const res = await app.request("/api/extract/checklist", upload(new Uint8Array(200_000)));
    expect(res.status).toBe(413);
  });

  it("responds 415 for files that aren't JPEG, PNG, or WebP, whatever their Content-Type says", async () => {
    let calls = 0;
    const { app } = makeApp({ provider: provider(async () => (calls++, "{}")) });
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    const res = await app.request("/api/extract/checklist", upload(svg, "image", "image/jpeg"));
    expect(res.status).toBe(415);
    expect(calls).toBe(0);
  });

  it("passes the composed prompt and generated schema to the provider", async () => {
    let seen: Parameters<VisionProvider["extract"]>[0] | undefined;
    const { app } = makeApp({ provider: provider(async (input) => ((seen = input), sample.expectedText)) });
    await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(seen?.prompt).toContain(checklistPaperType.prompt);
    expect(seen?.prompt).toContain("Never invent content");
    expect(seen?.jsonSchema).toMatchObject({ type: "object", required: ["title", "items"] });
    expect(seen?.mimeType).toBe("image/jpeg");
    expect([...seen!.image]).toEqual([...otherPhoto]);
  });

  it("responds 504 and aborts the call when the provider is too slow", async () => {
    let aborted = false;
    const slow = provider((input) => {
      input.signal.addEventListener("abort", () => (aborted = true));
      return new Promise(() => {});
    });
    const { app } = makeApp({ provider: slow, timeoutMs: 20 });
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(504);
    expect(aborted).toBe(true);
  });

  it("responds 502 when the provider fails", async () => {
    const { app } = makeApp({ provider: provider(async () => Promise.reject(new ProviderError("http", "boom", 500))) });
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("provider_error");
  });

  it("returns rejected, not an error, when the model sends garbage", async () => {
    const { app } = makeApp({ provider: provider(async () => "I think this is a cat.") });
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("rejected");
  });
});

describe("rate limiting", () => {
  const real = provider(async () => sample.expectedText, "openai");

  it("responds 429 with Retry-After after the per-IP limit", async () => {
    const { app } = makeApp({ provider: real, limiter: createRateLimiter({ perHour: 1, dailyCap: 100 }) });
    expect((await app.request("/api/extract/checklist", upload(otherPhoto))).status).toBe(200);
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(await res.json()).toMatchObject({ error: "rate_limited", message: expect.stringMatching(/sample photos/) });
  });

  it("responds 429 after the global daily cap", async () => {
    let ip = 0;
    const { app } = makeApp({ provider: real, limiter: createRateLimiter({ perHour: 100, dailyCap: 1 }), getClientIp: () => `ip-${ip++}` });
    await app.request("/api/extract/checklist", upload(otherPhoto));
    const res = await app.request("/api/extract/checklist", upload(otherPhoto));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("daily_cap_reached");
  });

  it("still serves sample photos from fixtures after the limit, without calling the provider", async () => {
    let calls = 0;
    const counting = provider(async () => (calls++, sample.expectedText), "openai");
    const { app } = makeApp({ provider: counting, limiter: createRateLimiter({ perHour: 0, dailyCap: 0 }) });
    const res = await app.request("/api/extract/checklist", upload(sampleBytes));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ok");
    expect(calls).toBe(0);
  });

  it("does not rate limit the mock provider", async () => {
    const { app } = makeApp({ limiter: createRateLimiter({ perHour: 0, dailyCap: 0 }) });
    expect((await app.request("/api/extract/checklist", upload(otherPhoto))).status).toBe(200);
  });
});

describe("logging", () => {
  it("never logs API keys or image bytes", async () => {
    // Simulates an adapter bug that puts the key in an error message.
    const leaky = provider(async () => Promise.reject(new ProviderError("http", `openai responded 401: bad key ${SECRET}`, 401)), "openai");
    const { app, lines } = makeApp({ provider: leaky, secrets: [SECRET] });
    await app.request("/api/extract/checklist", upload(otherPhoto));
    const ok = makeApp({ provider: provider(async () => sample.expectedText, "openai") });
    await ok.app.request("/api/extract/checklist", upload(otherPhoto));

    const all = [...lines, ...ok.lines].join("\n");
    expect(all).not.toContain(SECRET);
    expect(all).not.toContain(Buffer.from(otherPhoto).toString("base64"));
    expect(all).not.toContain("rice");
    expect(lines.some((l) => l.includes('"provider":"openai"') && l.includes('"httpStatus":502'))).toBe(true);
    expect(ok.lines.some((l) => l.includes('"latencyMs"') && l.includes('"status":"ok"'))).toBe(true);
  });
});

describe("sample endpoints", () => {
  it("lists samples and serves their bytes unchanged", async () => {
    const { app } = makeApp();
    const list = await (await app.request("/api/paper-types/checklist/samples")).json();
    expect(list).toEqual([{ id: "groceries", label: "Groceries", url: "/api/paper-types/checklist/samples/groceries/image" }]);
    const img = await app.request(list[0].url);
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(sampleBytes);
  });

  it("lists paper types", async () => {
    const { app } = makeApp();
    expect(await (await app.request("/api/paper-types")).json()).toEqual([{ id: "checklist", name: "Checklist" }]);
  });
});
