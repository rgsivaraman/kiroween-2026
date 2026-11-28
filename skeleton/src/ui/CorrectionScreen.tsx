import { useMemo, useState } from "react";
import { evaluate } from "../core/pipeline.ts";
import type { ExtractionResult, PaperTypeWithView } from "../core/types.ts";
import { formatPath } from "./issues.tsx";

export interface CorrectionScreenProps<Raw, Valid> {
  paperType: PaperTypeWithView<Raw, Valid>;
  /** Object URL or path of the photo that was read. */
  photoUrl: string;
  initial: ExtractionResult<Raw, Valid>;
  onAccept(value: Valid): void;
  onRetake(): void;
}

/**
 * Shows the photo next to the extracted data. Every edit is re-validated locally
 * with the same code the server ran, so there is no round trip.
 */
export function CorrectionScreen<Raw, Valid>({ paperType, photoUrl, initial, onAccept, onRetake }: CorrectionScreenProps<Raw, Valid>) {
  // A rejected result has nothing the view can edit, until the user picks the empty template.
  const [draft, setDraft] = useState<Raw | undefined>(initial.status === "rejected" ? undefined : initial.raw);
  const result = useMemo(() => (draft === undefined ? initial : evaluate(paperType, draft)), [draft, initial, paperType]);

  const errors = result.issues.filter((i) => i.severity === "error");
  const uncertain = result.issues.filter((i) => i.severity === "uncertain");
  const canAccept = result.status !== "rejected" && result.value !== undefined && errors.length === 0;
  const { CorrectionView } = paperType;

  return (
    <section className="ink-correction" aria-label="Check what the AI read">
      <figure className="ink-correction__photo">
        <img src={photoUrl} alt="The photo you took" />
      </figure>

      <div className="ink-correction__panel">
        {draft === undefined ? (
          <div className="ink-rejected" role="alert">
            <h2>The spirits couldn't read this sheet</h2>
            <ul className="ink-issue-list">
              {result.issues.slice(0, 5).map((issue, i) => (
                <li key={i}>
                  <strong>{formatPath(issue.path)}:</strong> {issue.message}
                </li>
              ))}
            </ul>
            <div className="ink-row">
              <button type="button" className="ink-button ink-button--primary" onClick={onRetake}>
                Retake photo
              </button>
              <button type="button" className="ink-button" onClick={() => setDraft(paperType.emptyTemplate())}>
                Start from an empty template
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="ink-summary" aria-live="polite">
              {errors.length > 0
                ? `${errors.length} ${errors.length === 1 ? "thing needs" : "things need"} fixing before this can come alive.`
                : uncertain.length > 0
                  ? `Looks readable. Please check the ${uncertain.length} highlighted ${uncertain.length === 1 ? "spot" : "spots"}.`
                  : "Everything checks out."}
            </p>

            <CorrectionView value={draft} issues={result.issues} onChange={setDraft} />

            <div className="ink-row ink-correction__footer">
              <button type="button" className="ink-button" onClick={onRetake}>
                Retake photo
              </button>
              <button
                type="button"
                className="ink-button ink-button--primary"
                disabled={!canAccept}
                onClick={() => {
                  if (canAccept) onAccept(result.value as Valid);
                }}
              >
                Bring it to life
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
