import { sha256Hex } from "./image.ts";
import type { ImageMimeType, VisionProvider } from "./types.ts";

/** A sample photo and the extraction we expect for it. */
export interface SampleFixture {
  paperTypeId: string;
  /** File name without extension, e.g. "haunted-1". */
  id: string;
  label: string;
  fileName: string;
  mimeType: ImageMimeType;
  bytes: Uint8Array;
  sha256: string;
  /** Contents of the sibling .expected.json file. */
  expectedText: string;
}

/** Returned for images that aren't samples. It fails every real schema, so the pipeline rejects it. */
export const MOCK_UNKNOWN_IMAGE_RESPONSE = "{}";

export function createFixtureIndex(samples: readonly SampleFixture[]): Map<string, SampleFixture> {
  return new Map(samples.map((sample) => [sample.sha256, sample]));
}

/**
 * Answers from sample fixtures without calling any model. Used by tests,
 * offline demos, and as the fallback for sample photos when rate limits are hit.
 */
export function createMockProvider(samples: readonly SampleFixture[]): VisionProvider {
  const byHash = createFixtureIndex(samples);
  return {
    name: "mock",
    async extract({ image }) {
      return byHash.get(sha256Hex(image))?.expectedText ?? MOCK_UNKNOWN_IMAGE_RESPONSE;
    },
  };
}
