import { z } from "zod";
import type { Issue, PaperType } from "../core/types.ts";

/**
 * A tiny paper type used only by skeleton tests, so the skeleton can be tested
 * without depending on any app.
 */
export const checklistRawSchema = z.object({
  title: z.string(),
  items: z.array(
    z.object({
      text: z.string(),
      checked: z.boolean(),
      confidence: z.number().min(0).max(1),
    }),
  ),
});

export type ChecklistRaw = z.infer<typeof checklistRawSchema>;
export interface Checklist {
  title: string;
  items: { text: string; checked: boolean }[];
}

export const checklistPaperType: PaperType<ChecklistRaw, Checklist> = {
  id: "checklist",
  name: "Checklist",
  rawSchema: checklistRawSchema,
  prompt: "Read the handwritten checklist. Return the title and each item, and whether its box is ticked.",
  validate(raw) {
    const issues: Issue[] = [];
    if (raw.title.trim() === "") issues.push({ path: ["title"], severity: "error", message: "The checklist needs a title." });
    raw.items.forEach((item, i) => {
      if (item.text.trim() === "") {
        issues.push({ path: ["items", i, "text"], severity: "error", message: "This item is empty." });
      } else if (item.confidence < 0.6) {
        issues.push({ path: ["items", i, "text"], severity: "uncertain", message: "Is this what it says?" });
      }
    });
    if (issues.some((issue) => issue.severity === "error")) return { issues };
    return {
      value: { title: raw.title.trim(), items: raw.items.map(({ text, checked }) => ({ text: text.trim(), checked })) },
      issues,
    };
  },
  emptyTemplate: () => ({ title: "", items: [] }),
};
