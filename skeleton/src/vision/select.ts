import { createAnthropicProvider } from "./anthropic.ts";
import { createGeminiProvider } from "./gemini.ts";
import { createMockProvider, type SampleFixture } from "./mock.ts";
import { createOpenAIProvider } from "./openai.ts";
import type { FetchLike, VisionProvider } from "./types.ts";

export const PROVIDER_NAMES = ["gemini", "openai", "anthropic", "mock"] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

/** Defaults as of November 2026. Override with GEMINI_MODEL, OPENAI_MODEL, or ANTHROPIC_MODEL. */
export const DEFAULT_MODELS = {
  gemini: "gemini-3.8-flash",
  openai: "gpt-6.2-astra",
  anthropic: "claude-sonnet-5-5",
} as const;

export class ConfigError extends Error {
  override name = "ConfigError";
}

export type ProviderEnv = Partial<Record<string, string | undefined>>;

function requireKey(env: ProviderEnv, provider: ProviderName, keyVar: string): string {
  const key = env[keyVar]?.trim();
  if (!key) throw new ConfigError(`VISION_PROVIDER=${provider} requires ${keyVar} to be set`);
  return key;
}

/**
 * Picks the vision provider from VISION_PROVIDER. Throws ConfigError at startup
 * for unknown providers or a missing API key. Defaults to mock when unset.
 */
export function selectProvider(env: ProviderEnv, options: { samples: readonly SampleFixture[]; fetch?: FetchLike }): VisionProvider {
  const name = (env.VISION_PROVIDER?.trim() || "mock").toLowerCase();
  const extra = options.fetch ? { fetch: options.fetch } : {};

  switch (name) {
    case "mock":
      return createMockProvider(options.samples);
    case "gemini":
      return createGeminiProvider({ apiKey: requireKey(env, name, "GEMINI_API_KEY"), model: env.GEMINI_MODEL?.trim() || DEFAULT_MODELS.gemini, ...extra });
    case "openai":
      return createOpenAIProvider({ apiKey: requireKey(env, name, "OPENAI_API_KEY"), model: env.OPENAI_MODEL?.trim() || DEFAULT_MODELS.openai, ...extra });
    case "anthropic":
      return createAnthropicProvider({
        apiKey: requireKey(env, name, "ANTHROPIC_API_KEY"),
        model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODELS.anthropic,
        ...extra,
      });
    default:
      throw new ConfigError(`VISION_PROVIDER must be one of ${PROVIDER_NAMES.join(", ")} (got "${name}")`);
  }
}
