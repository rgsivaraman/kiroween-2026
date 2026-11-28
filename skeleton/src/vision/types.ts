import type { JsonSchema } from "../core/json-schema.ts";

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

export interface VisionInput {
  image: Uint8Array;
  mimeType: ImageMimeType;
  prompt: string;
  jsonSchema: JsonSchema;
  signal: AbortSignal;
}

export interface VisionProvider {
  name: string;
  /** Returns the model's raw text. The caller parses and validates it. */
  extract(input: VisionInput): Promise<string>;
}

export type ProviderErrorKind = "http" | "network" | "refusal" | "empty" | "aborted";

/** A provider call failed. The message is safe to log: it never contains keys or image data. */
export class ProviderError extends Error {
  override name = "ProviderError";
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
