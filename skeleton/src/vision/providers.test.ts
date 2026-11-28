import { describe, expect, it } from "vitest";
import { createAnthropicProvider } from "./anthropic.ts";
import { createGeminiProvider } from "./gemini.ts";
import { createOpenAIProvider } from "./openai.ts";
import { ProviderError, type FetchLike, type VisionInput } from "./types.ts";

const KEY = "sk-test-SECRET-1234567890";
const IMAGE = new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0x02]);
const IMAGE_B64 = Buffer.from(IMAGE).toString("base64");
const SCHEMA = { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false };

function input(): VisionInput {
  return { image: IMAGE, mimeType: "image/jpeg", prompt: "Read it.", jsonSchema: SCHEMA, signal: new AbortController().signal };
}

interface Captured {
  url: string;
  headers: Record<string, string>;
  body: any;
}

function stubFetch(status: number, responseBody: unknown): { fetch: FetchLike; calls: Captured[] } {
  const calls: Captured[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return new Response(typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody), { status });
  };
  return { fetch, calls };
}

describe("gemini adapter", () => {
  it("sends the image, prompt, and schema, with the key in a header", async () => {
    const { fetch, calls } = stubFetch(200, { candidates: [{ content: { parts: [{ text: '{"a":' }, { text: '"x"}' }] } }] });
    const provider = createGeminiProvider({ apiKey: KEY, model: "gemini-test", fetch });
    await expect(provider.extract(input())).resolves.toBe('{"a":"x"}');

    const call = calls[0]!;
    expect(call.url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");
    expect(call.url).not.toContain(KEY);
    expect(call.headers["x-goog-api-key"]).toBe(KEY);
    expect(call.body.contents[0].parts).toEqual([{ inlineData: { mimeType: "image/jpeg", data: IMAGE_B64 } }, { text: "Read it." }]);
    expect(call.body.generationConfig).toMatchObject({ responseMimeType: "application/json", responseJsonSchema: SCHEMA });
  });

  it("reports a blocked prompt as a refusal", async () => {
    const { fetch } = stubFetch(200, { promptFeedback: { blockReason: "SAFETY" } });
    const provider = createGeminiProvider({ apiKey: KEY, model: "m", fetch });
    await expect(provider.extract(input())).rejects.toMatchObject({ kind: "refusal" });
  });
});

describe("openai adapter", () => {
  it("uses the Responses API with a strict json_schema format", async () => {
    const { fetch, calls } = stubFetch(200, {
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: '{"a":"x"}' }] }],
    });
    const provider = createOpenAIProvider({ apiKey: KEY, model: "gpt-test", fetch });
    await expect(provider.extract(input())).resolves.toBe('{"a":"x"}');

    const call = calls[0]!;
    expect(call.url).toBe("https://api.openai.com/v1/responses");
    expect(call.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(call.body.model).toBe("gpt-test");
    expect(call.body.input[0].content[0]).toMatchObject({ type: "input_image", image_url: `data:image/jpeg;base64,${IMAGE_B64}` });
    expect(call.body.text.format).toEqual({ type: "json_schema", name: "extraction", strict: true, schema: SCHEMA });
  });

  it("reports refusals", async () => {
    const { fetch } = stubFetch(200, { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "no" }] }] });
    const provider = createOpenAIProvider({ apiKey: KEY, model: "m", fetch });
    await expect(provider.extract(input())).rejects.toMatchObject({ kind: "refusal" });
  });

  it("reports incomplete responses", async () => {
    const { fetch } = stubFetch(200, { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } });
    const provider = createOpenAIProvider({ apiKey: KEY, model: "m", fetch });
    await expect(provider.extract(input())).rejects.toThrow(/max_output_tokens/);
  });
});

describe("anthropic adapter", () => {
  it("uses output_config.format with the image before the text", async () => {
    const { fetch, calls } = stubFetch(200, { content: [{ type: "text", text: '{"a":"x"}' }], stop_reason: "end_turn" });
    const provider = createAnthropicProvider({ apiKey: KEY, model: "claude-test", fetch });
    await expect(provider.extract(input())).resolves.toBe('{"a":"x"}');

    const call = calls[0]!;
    expect(call.url).toBe("https://api.anthropic.com/v1/messages");
    expect(call.headers["x-api-key"]).toBe(KEY);
    expect(call.headers["anthropic-version"]).toBeTruthy();
    expect(call.body.messages[0].content).toEqual([
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: IMAGE_B64 } },
      { type: "text", text: "Read it." },
    ]);
    expect(call.body.output_config).toEqual({ format: { type: "json_schema", schema: SCHEMA } });
  });

  it("reports refusals", async () => {
    const { fetch } = stubFetch(200, { content: [], stop_reason: "refusal" });
    const provider = createAnthropicProvider({ apiKey: KEY, model: "m", fetch });
    await expect(provider.extract(input())).rejects.toMatchObject({ kind: "refusal" });
  });
});

describe("error handling shared by all adapters", () => {
  const factories = [createGeminiProvider, createOpenAIProvider, createAnthropicProvider];

  it.each(factories)("redacts the key from HTTP error bodies (%#)", async (create) => {
    const { fetch } = stubFetch(401, { error: { message: `Invalid key ${KEY}` } });
    const error = await create({ apiKey: KEY, model: "m", fetch }).extract(input()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).status).toBe(401);
    expect((error as ProviderError).message).not.toContain(KEY);
    expect((error as ProviderError).message).toContain("[redacted]");
  });

  it.each(factories)("reports aborted requests as aborted (%#)", async (create) => {
    const controller = new AbortController();
    const fetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    const promise = create({ apiKey: KEY, model: "m", fetch }).extract({ ...input(), signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ kind: "aborted" });
  });

  it.each(factories)("reports non-JSON responses (%#)", async (create) => {
    const { fetch } = stubFetch(200, "<html>oops</html>");
    await expect(create({ apiKey: KEY, model: "m", fetch }).extract(input())).rejects.toBeInstanceOf(ProviderError);
  });
});
