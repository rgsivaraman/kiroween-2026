import { serve, type ServerType } from "@hono/node-server";
import { createRegistry } from "../core/registry.ts";
import type { AnyPaperType } from "../core/types.ts";
import { ConfigError, selectProvider, type ProviderEnv } from "../vision/select.ts";
import { createApp } from "./app.ts";
import { createClientIpResolver } from "./client-ip.ts";
import { jsonLogger, type Logger } from "./logger.ts";
import { createRateLimiter } from "./rate-limit.ts";
import { loadSamples } from "./samples.ts";

export interface ServerConfig {
  port: number;
  perHour: number;
  dailyCap: number;
  trustProxy: boolean;
}

function positiveInt(env: ProviderEnv, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new ConfigError(`${name} must be a whole number (got "${raw}")`);
  return value;
}

export function readServerConfig(env: ProviderEnv): ServerConfig {
  return {
    port: positiveInt(env, "PORT", 8787),
    perHour: positiveInt(env, "RATE_LIMIT_PER_HOUR", 20),
    dailyCap: positiveInt(env, "DAILY_CAP", 500),
    trustProxy: env.TRUST_PROXY?.trim().toLowerCase() === "true",
  };
}

/** Builds everything from env and starts listening. Throws on bad config, before listening. */
export async function startServer(options: {
  paperTypes: readonly AnyPaperType[];
  samplesRoot: string;
  env: ProviderEnv;
  logger?: Logger;
}): Promise<ServerType> {
  const logger = options.logger ?? jsonLogger;
  const config = readServerConfig(options.env);
  const registry = createRegistry(options.paperTypes);
  const samples = await loadSamples(
    options.samplesRoot,
    registry.list().map((r) => r.paperType.id),
    (message) => logger.info("sample_skipped", { message }),
  );
  const provider = selectProvider(options.env, { samples });

  const app = createApp({
    registry,
    provider,
    samples,
    limiter: createRateLimiter({ perHour: config.perHour, dailyCap: config.dailyCap }),
    getClientIp: createClientIpResolver({ trustProxy: config.trustProxy }),
    logger,
    secrets: ["GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"].map((name) => options.env[name]?.trim() ?? "").filter(Boolean),
  });

  return serve({ fetch: app.fetch, port: config.port }, (info) => {
    logger.info("server_started", {
      port: info.port,
      provider: provider.name,
      paperTypes: registry.list().length,
      samples: samples.length,
    });
  });
}
