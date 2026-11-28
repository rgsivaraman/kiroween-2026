import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./theme.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// [foreground, background, minimum ratio]. 4.5 for text (WCAG AA), 3 for focus rings and outlines.
const PAIRS: [string, string, number][] = [
  ["ink", "parchment", 4.5],
  ["ink-soft", "parchment", 4.5],
  ["ink", "parchment-deep", 4.5],
  ["on-blood", "blood", 4.5],
  ["blood", "parchment", 4.5],
  ["ember", "parchment", 4.5],
  ["ink", "uncertain-bg", 4.5],
  ["ember", "uncertain-bg", 4.5],
  ["ink", "error-bg", 4.5],
  ["blood", "error-bg", 4.5],
  ["moss", "parchment", 3],
];

describe("theme contrast", () => {
  it.each(PAIRS)("--%s on --%s meets %s:1", (fg, bg, min) => {
    expect(tokens[fg], `missing --${fg}`).toBeDefined();
    expect(tokens[bg], `missing --${bg}`).toBeDefined();
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(min);
  });
});
