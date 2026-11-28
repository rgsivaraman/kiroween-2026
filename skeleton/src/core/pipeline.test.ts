import { describe, expect, it } from "vitest";
import { checklistPaperType } from "../test-support/checklist-paper-type.ts";
import { runPipeline, stripCodeFence } from "./pipeline.ts";

describe("stripCodeFence", () => {
  it("removes a json fence", () => {
    expect(stripCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });
  it("removes a bare fence", () => {
    expect(stripCodeFence('```\n[1]\n```')).toBe("[1]");
  });
  it("leaves unfenced text alone", () => {
    expect(stripCodeFence('{"a":1}')).toBe('{"a":1}');
  });
});

describe("runPipeline status", () => {
  it("is rejected for text that isn't JSON", () => {
    const result = runPipeline(checklistPaperType, "Sorry, I can't read that.");
    expect(result.status).toBe("rejected");
    expect(result.issues[0]?.message).toMatch(/valid JSON/);
  });

  it("is rejected with field paths when the schema fails", () => {
    const result = runPipeline(checklistPaperType, JSON.stringify({ title: 3, items: [] }));
    expect(result.status).toBe("rejected");
    expect(result.issues.map((i) => i.path)).toContainEqual(["title"]);
  });

  it("is needs_review without a value when there are errors", () => {
    const result = runPipeline(checklistPaperType, JSON.stringify({ title: "", items: [] }));
    expect(result.status).toBe("needs_review");
    expect(result.value).toBeUndefined();
  });

  it("is needs_review with a value when there are only uncertain issues", () => {
    const raw = { title: "Shop", items: [{ text: "rice", checked: false, confidence: 0.3 }] };
    const result = runPipeline(checklistPaperType, JSON.stringify(raw));
    expect(result.status).toBe("needs_review");
    expect(result.value).toEqual({ title: "Shop", items: [{ text: "rice", checked: false }] });
    expect(result.issues).toEqual([{ path: ["items", 0, "text"], severity: "uncertain", message: "Is this what it says?" }]);
  });

  it("is ok when there are no issues", () => {
    const raw = { title: "Shop", items: [{ text: "rice", checked: true, confidence: 0.9 }] };
    const result = runPipeline(checklistPaperType, "```json\n" + JSON.stringify(raw) + "\n```");
    expect(result).toEqual({ status: "ok", raw, value: { title: "Shop", items: [{ text: "rice", checked: true }] }, issues: [] });
  });
});
