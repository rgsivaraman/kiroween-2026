import { toBase64 } from "./image.ts";
import { asArray, asRecord, postJson } from "./http.ts";
import { ProviderError, type FetchLike, type VisionProvider } from "./types.ts";

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  fetch?: FetchLike;
}

const API_VERSION = "2026-10-21";

/** Anthropic Messages API with output_config.format (JSON outputs). */
export function createAnthropicProvider({ apiKey, model, fetch: fetchImpl = fetch }: AnthropicOptions): VisionProvider {
  return {
    name: "anthropic",
    async extract({ image, mimeType, prompt, jsonSchema, signal }) {
      const body = {
        model,
        max_tokens: 8192,
        messages: [
          {
            role: "user",
            // Images before text works best for Claude.
            content: [
              { type: "image", source: { type: "base64", media_type: mimeType, data: toBase64(image) } },
              { type: "text", text: prompt },
            ],
          },
        ],
        output_config: { format: { type: "json_schema", schema: jsonSchema } },
      };
      const json = asRecord(
        await postJson(
          fetchImpl,
          "anthropic",
          "https://api.anthropic.com/v1/messages",
          { "x-api-key": apiKey, "anthropic-version": API_VERSION },
          body,
          signal,
          [apiKey],
        ),
      );

      if (json.stop_reason === "refusal") throw new ProviderError("refusal", "anthropic refused to read the image");

      const text = asArray(json.content)
        .map((block) => asRecord(block))
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text as string)
        .join("");
      if (text === "") throw new ProviderError("empty", `anthropic returned no text (stop_reason: ${String(json.stop_reason)})`);
      return text;
    },
  };
}
