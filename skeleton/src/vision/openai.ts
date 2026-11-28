import { toBase64 } from "./image.ts";
import { asArray, asRecord, postJson } from "./http.ts";
import { ProviderError, type FetchLike, type VisionProvider } from "./types.ts";

export interface OpenAIOptions {
  apiKey: string;
  model: string;
  fetch?: FetchLike;
}

/** OpenAI Responses API with a strict json_schema text format. */
export function createOpenAIProvider({ apiKey, model, fetch: fetchImpl = fetch }: OpenAIOptions): VisionProvider {
  return {
    name: "openai",
    async extract({ image, mimeType, prompt, jsonSchema, signal }) {
      const body = {
        model,
        input: [
          {
            role: "user",
            content: [
              { type: "input_image", image_url: `data:${mimeType};base64,${toBase64(image)}`, detail: "high" },
              { type: "input_text", text: prompt },
            ],
          },
        ],
        text: { format: { type: "json_schema", name: "extraction", strict: true, schema: jsonSchema } },
      };
      const json = asRecord(
        await postJson(fetchImpl, "openai", "https://api.openai.com/v1/responses", { authorization: `Bearer ${apiKey}` }, body, signal, [apiKey]),
      );

      if (json.status === "incomplete") {
        const reason = asRecord(json.incomplete_details).reason;
        throw new ProviderError("empty", `openai response was incomplete (${typeof reason === "string" ? reason : "unknown"})`);
      }

      let text = "";
      for (const item of asArray(json.output)) {
        for (const part of asArray(asRecord(item).content)) {
          const p = asRecord(part);
          if (p.type === "refusal") throw new ProviderError("refusal", "openai refused to read the image");
          if (p.type === "output_text" && typeof p.text === "string") text += p.text;
        }
      }
      if (text === "" && typeof json.output_text === "string") text = json.output_text;
      if (text === "") throw new ProviderError("empty", "openai returned no text");
      return text;
    },
  };
}
