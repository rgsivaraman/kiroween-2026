import { describe, expect, it } from "vitest";
import { sha256Hex, sniffImageType } from "./image.ts";
import { createMockProvider, MOCK_UNKNOWN_IMAGE_RESPONSE, type SampleFixture } from "./mock.ts";
import { ConfigError, selectProvider } from "./select.ts";

const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const sample: SampleFixture = {
  paperTypeId: "checklist",
  id: "groceries",
  label: "Groceries",
  fileName: "groceries.png",
  mimeType: "image/png",
  bytes: sampleBytes,
  sha256: sha256Hex(sampleBytes),
  expectedText: '{"title":"Groceries","items":[]}',
};

const signal = new AbortController().signal;
const call = { mimeType: "image/png" as const, prompt: "", jsonSchema: {}, signal };

describe("selectProvider", () => {
  it("defaults to mock when VISION_PROVIDER is unset", () => {
    expect(selectProvider({}, { samples: [] }).name).toBe("mock");
  });

  it.each([
    ["gemini", "GEMINI_API_KEY"],
    ["openai", "OPENAI_API_KEY"],
    ["anthropic", "ANTHROPIC_API_KEY"],
  ])("selects %s when its key is set, and fails clearly when %s is missing", (name, keyVar) => {
    expect(selectProvider({ VISION_PROVIDER: name, [keyVar]: "key-1234" }, { samples: [] }).name).toBe(name);
    expect(() => selectProvider({ VISION_PROVIDER: name }, { samples: [] })).toThrow(new ConfigError(`VISION_PROVIDER=${name} requires ${keyVar} to be set`));
    expect(() => selectProvider({ VISION_PROVIDER: name, [keyVar]: "  " }, { samples: [] })).toThrow(ConfigError);
  });

  it("rejects unknown providers", () => {
    expect(() => selectProvider({ VISION_PROVIDER: "clippy" }, { samples: [] })).toThrow(/must be one of/);
  });
});

describe("mock provider", () => {
  it("returns the expected JSON for a sample image", async () => {
    await expect(createMockProvider([sample]).extract({ ...call, image: sampleBytes })).resolves.toBe(sample.expectedText);
  });

  it("returns the unknown-image payload for anything else", async () => {
    await expect(createMockProvider([sample]).extract({ ...call, image: new Uint8Array([1]) })).resolves.toBe(MOCK_UNKNOWN_IMAGE_RESPONSE);
  });
});

describe("sniffImageType", () => {
  it("detects JPEG, PNG, and WebP from magic bytes", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(sampleBytes)).toBe("image/png");
    expect(sniffImageType(new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]))).toBe("image/webp");
  });

  it("rejects everything else", () => {
    expect(sniffImageType(new Uint8Array([]))).toBeUndefined();
    expect(sniffImageType(new Uint8Array(Buffer.from("GIF89a")))).toBeUndefined();
    expect(sniffImageType(new Uint8Array(Buffer.from("<svg></svg>")))).toBeUndefined();
  });
});
