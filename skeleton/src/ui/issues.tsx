import type { Issue, IssuePath } from "../core/types.ts";

function samePath(a: IssuePath, b: IssuePath): boolean {
  return a.length === b.length && a.every((part, i) => part === b[i]);
}

/** Issues attached exactly to this field. */
export function issuesAt(issues: readonly Issue[], path: IssuePath): Issue[] {
  return issues.filter((issue) => samePath(issue.path, path));
}

/** Issues on this field or anything inside it. */
export function issuesUnder(issues: readonly Issue[], path: IssuePath): Issue[] {
  return issues.filter((issue) => issue.path.length >= path.length && path.every((part, i) => issue.path[i] === part));
}

/** CSS class for a field: errors win over uncertain. Empty when the field is fine. */
export function issueClass(issues: readonly Issue[]): string {
  if (issues.some((i) => i.severity === "error")) return "ink-field ink-field--error";
  if (issues.length > 0) return "ink-field ink-field--uncertain";
  return "ink-field";
}

/** Inline messages to show under a field. Paper type views use this to highlight problems. */
export function IssueNote({ issues }: { issues: readonly Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="ink-issue-note">
      {issues.map((issue, i) => (
        <li key={i} className={`ink-issue ink-issue--${issue.severity}`}>
          <span className="ink-issue__badge">{issue.severity === "error" ? "Fix" : "Check"}</span> {issue.message}
        </li>
      ))}
    </ul>
  );
}

export function formatPath(path: IssuePath): string {
  if (path.length === 0) return "Whole sheet";
  return path.map((part) => (typeof part === "number" ? `#${part + 1}` : part)).join(" › ");
}
