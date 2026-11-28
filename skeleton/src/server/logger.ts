export type LogFields = Record<string, string | number | boolean | undefined>;

export interface Logger {
  info(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

/**
 * One JSON object per line. Callers pass only metadata: paper type, provider,
 * latency, outcome. Never pass API keys, image bytes, or extracted content.
 */
export const jsonLogger: Logger = {
  info: (event, fields) => console.log(JSON.stringify({ level: "info", event, ...fields })),
  error: (event, fields) => console.error(JSON.stringify({ level: "error", event, ...fields })),
};

/** Wraps a logger so the given secrets never appear in any string field. */
export function withRedaction(logger: Logger, secrets: readonly string[]): Logger {
  const usable = secrets.filter((s) => s.length >= 4);
  if (usable.length === 0) return logger;
  const scrub = (fields?: LogFields): LogFields | undefined => {
    if (!fields) return fields;
    const out: LogFields = {};
    for (const [key, value] of Object.entries(fields)) {
      out[key] = typeof value === "string" ? usable.reduce((text, secret) => text.split(secret).join("[redacted]"), value) : value;
    }
    return out;
  };
  return {
    info: (event, fields) => logger.info(event, scrub(fields)),
    error: (event, fields) => logger.error(event, scrub(fields)),
  };
}

export function errorSummary(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return typeof error;
}
