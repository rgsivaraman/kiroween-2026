import type { ExtractionResult, Issue, IssuePath, PaperType, ValidationResult } from "./types.ts";

const FENCE = /^\s*```[a-zA-Z]*\s*\n?([\s\S]*?)\n?\s*```\s*$/;

/** Removes a single Markdown code fence around the whole text, if present. */
export function stripCodeFence(text: string): string {
  const match = FENCE.exec(text);
  return match ? (match[1] ?? "") : text;
}

function toIssuePath(path: readonly PropertyKey[]): IssuePath {
  return path.map((part) => (typeof part === "number" ? part : String(part)));
}

function isIssue(value: unknown): value is Issue {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    Array.isArray(v.path) &&
    v.path.every((p) => typeof p === "string" || typeof p === "number") &&
    (v.severity === "error" || v.severity === "uncertain") &&
    typeof v.message === "string"
  );
}

function internalError(message: string): Issue {
  return { path: [], severity: "error", message };
}

/**
 * Runs schema parsing and domain validation on an already-parsed value.
 * Used by the server after JSON parsing, and by the client after every edit.
 * Never throws.
 */
export function evaluate<Raw, Valid>(
  paperType: PaperType<Raw, Valid>,
  candidate: unknown,
  onInternalError: (error: unknown) => void = () => {},
): ExtractionResult<Raw, Valid> {
  let parsed: ReturnType<typeof paperType.rawSchema.safeParse>;
  try {
    parsed = paperType.rawSchema.safeParse(candidate);
  } catch (error) {
    onInternalError(error);
    return { status: "rejected", raw: candidate, issues: [internalError("The extracted data could not be checked.")] };
  }

  if (!parsed.success) {
    const issues: Issue[] = parsed.error.issues.map((issue) => ({
      path: toIssuePath(issue.path),
      severity: "error",
      message: issue.message,
    }));
    if (issues.length === 0) issues.push(internalError("The extracted data doesn't match the expected format."));
    return { status: "rejected", raw: candidate, issues };
  }

  const raw = parsed.data;
  let result: ValidationResult<Valid>;
  try {
    result = paperType.validate(raw);
  } catch (error) {
    onInternalError(error);
    return { status: "rejected", raw, issues: [internalError("The extracted data could not be checked.")] };
  }

  // A buggy validator must not be able to break the status rules, so re-check its output.
  if (result === null || typeof result !== "object" || !Array.isArray(result.issues) || !result.issues.every(isIssue)) {
    onInternalError(new Error(`Paper type "${paperType.id}" returned a malformed ValidationResult`));
    return { status: "rejected", raw, issues: [internalError("The extracted data could not be checked.")] };
  }

  const issues = [...result.issues];
  const hasError = issues.some((issue) => issue.severity === "error");

  if (hasError) return { status: "needs_review", raw, issues };

  if (result.value === undefined) {
    onInternalError(new Error(`Paper type "${paperType.id}" returned no value and no error issues`));
    return { status: "needs_review", raw, issues: [...issues, internalError("The extracted data could not be checked.")] };
  }

  if (issues.length > 0) return { status: "needs_review", raw, value: result.value, issues };
  return { status: "ok", raw, value: result.value, issues: [] };
}

/**
 * Turns the model's raw text into an ExtractionResult. Never throws, whatever the text is.
 */
export function runPipeline<Raw, Valid>(
  paperType: PaperType<Raw, Valid>,
  rawText: string,
  onInternalError?: (error: unknown) => void,
): ExtractionResult<Raw, Valid> {
  let candidate: unknown;
  try {
    candidate = JSON.parse(stripCodeFence(String(rawText)));
  } catch {
    return {
      status: "rejected",
      raw: null,
      issues: [internalError("The AI's answer wasn't valid JSON.")],
    };
  }
  return evaluate(paperType, candidate, onInternalError);
}

/** True when the result can be handed to the app. */
export function isAcceptable<Raw, Valid>(result: ExtractionResult<Raw, Valid>): result is ExtractionResult<Raw, Valid> & { value: Valid } {
  return result.status !== "rejected" && result.value !== undefined && !result.issues.some((i) => i.severity === "error");
}
