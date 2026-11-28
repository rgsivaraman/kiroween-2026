/** Shapes shared by the server and the browser client. */

export type ApiErrorCode =
  | "unknown_paper_type"
  | "missing_image"
  | "image_too_large"
  | "unsupported_image_type"
  | "rate_limited"
  | "daily_cap_reached"
  | "provider_timeout"
  | "provider_error"
  | "internal_error";

export interface ApiErrorBody {
  error: ApiErrorCode;
  message: string;
  retryAfterSeconds?: number;
}

export interface SampleInfo {
  id: string;
  label: string;
  /** Path to fetch the image bytes from, relative to the API origin. */
  url: string;
}

export interface PaperTypeInfo {
  id: string;
  name: string;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
