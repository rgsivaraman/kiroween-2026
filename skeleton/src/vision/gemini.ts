import { toBase64 } from "./image.ts";
import { asArray, asRecord, postJson } from "./http.ts";
import { ProviderError, type FetchLike, type VisionProvider } from "./types.ts";

export interface GeminiOptions {
  apiKey: string;
  model: string;
  fetch?: FetchLike;
}

/** Gemini generateContent with responseJsonSchema (structured output). */
export function createGeminiProvider({ apiKey, model, fetch: fetchImpl = fetch }: GeminiOptions): VisionProvider {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  return {
    name: "gemini",
    async extract({ image, mimeType, prompt, jsonSchema, signal }) {
      const body = {
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType, data: toBase64(image) } }, { text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema,
          temperature: 0,
        },
      };
      // The key goes in a header, not the URL, so it can't leak through logged URLs.
      const json = asRecord(await postJson(fetchImpl, "gemini", url, { "x-goog-api-key": apiKey }, body, signal, [apiKey]));

      const blockReason = asRecord(json.promptFeedback).blockReason;
      if (typeof blockReason === "string") throw new ProviderError("refusal", `gemini blocked the request: ${blockReason}`);

      const candidate = asRecord(asArray(json.candidates)[0]);
      const text = asArray(asRecord(candidate.content).parts)
        .map((part) => asRecord(part).text)
        .filter((t): t is string => typeof t === "string")
        .join("");
      if (text === "") {
        const finish = typeof candidate.finishReason === "string" ? candidate.finishReason : "unknown";
        throw new ProviderError("empty", `gemini returned no text (finishReason: ${finish})`);
      }
      return text;
    },
  };
}
