import { expect } from "vitest";
import type { ExtractionResult } from "../core/types.ts";

/** The status rules from Requirement 4, checked on any result. */
export function expectResultInvariants(result: ExtractionResult<unknown, unknown>): void {
  expect(["ok", "needs_review", "rejected"]).toContain(result.status);
  expect(Array.isArray(result.issues)).toBe(true);
  const hasError = result.issues.some((issue) => issue.severity === "error");

  switch (result.status) {
    case "ok":
      expect(result.issues).toEqual([]);
      expect(result.value).not.toBeUndefined();
      break;
    case "needs_review":
      expect(result.issues.length).toBeGreaterThan(0);
      if (hasError) expect(result.value).toBeUndefined();
      else expect(result.value).not.toBeUndefined();
      break;
    case "rejected":
      expect(hasError).toBe(true);
      expect("value" in result).toBe(false);
      break;
  }
}
