import type { ApiErrorBody, ApiErrorCode, SampleInfo } from "../core/api.ts";
import type { ExtractionResult } from "../core/types.ts";

export type ClientErrorCode = ApiErrorCode | "network_error";

export interface ClientError {
  error: ClientErrorCode;
  message: string;
  status?: number;
  retryAfterSeconds?: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ClientError };

export interface ApiClient {
  extract(paperTypeId: string, image: Blob): Promise<ApiResult<ExtractionResult<unknown, unknown>>>;
  listSamples(paperTypeId: string): Promise<ApiResult<SampleInfo[]>>;
  /** Fetches a sample's original bytes from the URL returned by listSamples. They are uploaded unchanged so the server recognises them. */
  fetchSample(sample: SampleInfo): Promise<ApiResult<Blob>>;
}

const NETWORK_ERROR: ClientError = { error: "network_error", message: "Couldn't reach the server. Check your connection and try again." };

async function readError(response: Response): Promise<ClientError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    if (typeof body.error === "string" && typeof body.message === "string") {
      return {
        error: body.error,
        message: body.message,
        status: response.status,
        ...(typeof body.retryAfterSeconds === "number" ? { retryAfterSeconds: body.retryAfterSeconds } : {}),
      };
    }
  } catch {
    // fall through
  }
  return { error: "internal_error", message: "Something went wrong on the server.", status: response.status };
}

export function createApiClient(baseUrl = "", fetchImpl: typeof fetch = (...args) => fetch(...args)): ApiClient {
  const url = (path: string) => `${baseUrl}${path}`;

  async function call<T>(fullUrl: string, init: RequestInit | undefined, read: (r: Response) => Promise<T>): Promise<ApiResult<T>> {
    let response: Response;
    try {
      response = await fetchImpl(fullUrl, init);
    } catch {
      return { ok: false, error: NETWORK_ERROR };
    }
    if (!response.ok) return { ok: false, error: await readError(response) };
    try {
      return { ok: true, data: await read(response) };
    } catch {
      return { ok: false, error: { error: "internal_error", message: "The server sent an unexpected response.", status: response.status } };
    }
  }

  return {
    extract(paperTypeId, image) {
      const form = new FormData();
      form.append("image", image, "photo");
      return call(url(`/api/extract/${encodeURIComponent(paperTypeId)}`), { method: "POST", body: form }, (r) => r.json());
    },
    listSamples(paperTypeId) {
      // Sample URLs come back relative to the API; make them usable as <img src> from any origin.
      return call(url(`/api/paper-types/${encodeURIComponent(paperTypeId)}/samples`), undefined, async (r) =>
        ((await r.json()) as SampleInfo[]).map((s) => ({ ...s, url: url(s.url) })),
      );
    },
    fetchSample(sample) {
      return call(sample.url, undefined, (r) => r.blob());
    },
  };
}
