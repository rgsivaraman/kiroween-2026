import type { CorrectionViewProps, PaperTypeWithView } from "../core/types.ts";
import { IssueNote, issueClass, issuesAt } from "../ui/issues.tsx";
import { checklistPaperType, type Checklist, type ChecklistRaw } from "./checklist-paper-type.ts";

function ChecklistView({ value, issues, onChange }: CorrectionViewProps<ChecklistRaw>) {
  const titleIssues = issuesAt(issues, ["title"]);
  return (
    <div>
      <label className={issueClass(titleIssues)}>
        Title
        <input value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} />
      </label>
      <IssueNote issues={titleIssues} />
      {value.items.map((item, i) => {
        const itemIssues = issuesAt(issues, ["items", i, "text"]);
        return (
          <div key={i}>
            <label className={issueClass(itemIssues)}>
              Item {i + 1}
              <input
                value={item.text}
                onChange={(e) => onChange({ ...value, items: value.items.map((it, j) => (j === i ? { ...it, text: e.target.value, confidence: 1 } : it)) })}
              />
            </label>
            <IssueNote issues={itemIssues} />
          </div>
        );
      })}
    </div>
  );
}

export const checklistWithView: PaperTypeWithView<ChecklistRaw, Checklist> = { ...checklistPaperType, CorrectionView: ChecklistView };
