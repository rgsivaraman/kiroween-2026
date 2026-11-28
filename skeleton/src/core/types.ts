import type { ComponentType } from "react";
import type { z } from "zod";

export type Severity = "error" | "uncertain";

export type IssuePath = (string | number)[];

export interface Issue {
  /** Path into the raw extraction, e.g. ["rows", 3, 7]. Empty for whole-document issues. */
  path: IssuePath;
  /** `error` blocks acceptance. `uncertain` asks the user to confirm. */
  severity: Severity;
  /** Shown to the user. */
  message: string;
}

export interface ValidationResult<Valid> {
  /** Present only when there are no `error` issues. */
  value?: Valid;
  issues: Issue[];
}

/**
 * Everything app-specific about one kind of paper, without any UI.
 * This is the part the server imports.
 */
export interface PaperType<Raw, Valid> {
  /** URL-safe id, e.g. "maze". Used in /api/extract/:paperTypeId and samples/<id>/. */
  id: string;
  name: string;
  /**
   * What the model must return. Every object property must be required
   * (use `.nullable()` instead of `.optional()`), so that the schema works with
   * every provider's structured-output mode. The registry checks this.
   */
  rawSchema: z.ZodType<Raw>;
  /** Instructions for the vision model. The skeleton attaches the JSON Schema. */
  prompt: string;
  /** Domain checks. Must be pure and deterministic, and should never throw. */
  validate(raw: Raw): ValidationResult<Valid>;
  /** Starting point when the user chooses to fill the sheet in by hand. Must pass rawSchema. */
  emptyTemplate(): Raw;
}

export interface CorrectionViewProps<Raw> {
  value: Raw;
  issues: Issue[];
  onChange(next: Raw): void;
}

/** A paper type plus its correction UI. This is the part the browser imports. */
export interface PaperTypeWithView<Raw, Valid> extends PaperType<Raw, Valid> {
  CorrectionView: ComponentType<CorrectionViewProps<Raw>>;
}

export type ExtractionStatus = "ok" | "needs_review" | "rejected";

export type ExtractionResult<Raw, Valid> =
  | { status: "ok"; raw: Raw; value: Valid; issues: Issue[] }
  | { status: "needs_review"; raw: Raw; value?: Valid; issues: Issue[] }
  | { status: "rejected"; raw: unknown; value?: undefined; issues: Issue[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPaperType = PaperType<any, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPaperTypeWithView = PaperTypeWithView<any, any>;
