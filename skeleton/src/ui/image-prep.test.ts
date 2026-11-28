import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeTargetSize, MAX_EDGE_PX } from "./image-prep.ts";

describe("computeTargetSize", () => {
  it("scales a 4032x3024 phone photo to 1600x1200", () => {
    expect(computeTargetSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
  });

  it("never upscales", () => {
    expect(computeTargetSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("keeps very thin images at least 1 px tall (found by the property test)", () => {
    expect(computeTargetSize(3204, 1)).toEqual({ width: 1600, height: 1 });
  });

  it("rejects images with no size", () => {
    expect(() => computeTargetSize(0, 100)).toThrow(RangeError);
  });

  it("keeps the long edge within the limit and the aspect ratio intact, for any size", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20_000 }), fc.integer({ min: 1, max: 20_000 }), (w, h) => {
        const out = computeTargetSize(w, h);
        expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(Math.max(MAX_EDGE_PX, 1));
        expect(out.width).toBeGreaterThanOrEqual(1);
        expect(out.height).toBeGreaterThanOrEqual(1);
        expect(out.width).toBeLessThanOrEqual(w);
        expect(out.height).toBeLessThanOrEqual(h);
        // Each side is the scaled size, rounded, but never below 1 px.
        const scale = Math.min(1, MAX_EDGE_PX / Math.max(w, h));
        for (const [got, original] of [[out.width, w], [out.height, h]] as const) {
          const exact = original * scale;
          if (exact < 1) expect(got).toBe(1);
          else expect(Math.abs(got - exact)).toBeLessThanOrEqual(0.5);
        }
      }),
      { numRuns: 500 },
    );
  });
});
