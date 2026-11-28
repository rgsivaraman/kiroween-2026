import { ProviderError, type FetchLike } from "./types.ts";

const MAX_ERROR_BODY = 300;

/** Replaces every occurrence of each secret with [redacted]. */
export function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret.length >= 4) out = out.split(secret).join("[redacted]");
  }
  return out;
}

/**
 * POSTs JSON and returns the parsed response body. Errors carry the HTTP status
 * and a short, redacted excerpt of the response body, never the request.
 */
export async function postJson(
  fetchImpl: FetchLike,
  provider: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
  secrets: readonly string[],
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw new ProviderError("aborted", `${provider} request was aborted`);
    const reason = error instanceof Error ? error.message : String(error);
    throw new ProviderError("network", redact(`${provider} request failed: ${reason}`, secrets));
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    const excerpt = redact(text.slice(0, MAX_ERROR_BODY), secrets);
    throw new ProviderError("http", `${provider} responded ${response.status}: ${excerpt}`, response.status);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError("http", `${provider} returned a response that isn't JSON`, response.status);
  }
}

/** Small helper for walking untyped JSON responses. */
export function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
