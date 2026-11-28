import { useId, type ChangeEvent } from "react";
import type { SampleInfo } from "../core/api.ts";

export const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp";

export interface PhotoCaptureProps {
  samples: readonly SampleInfo[];
  disabled?: boolean;
  /** Called with a photo the user took or uploaded. */
  onPhoto(file: File): void;
  onSample(sample: SampleInfo): void;
  /** Highlights the sample list, e.g. after the rate limit is hit. */
  emphasizeSamples?: boolean;
}

export function PhotoCapture({ samples, disabled, onPhoto, onSample, emphasizeSamples }: PhotoCaptureProps) {
  const cameraId = useId();
  const uploadId = useId();

  const handle = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onPhoto(file);
  };

  return (
    <section className="ink-capture" aria-label="Choose a photo">
      <div className="ink-capture__actions">
        {/* capture="environment" opens the rear camera on phones; it is ignored on desktop. */}
        <label htmlFor={cameraId} className="ink-button ink-button--primary" aria-disabled={disabled}>
          Take a photo
        </label>
        <input id={cameraId} className="ink-visually-hidden" type="file" accept={ACCEPTED_IMAGE_TYPES} capture="environment" disabled={disabled} onChange={handle} />

        <label htmlFor={uploadId} className="ink-button" aria-disabled={disabled}>
          Upload a photo
        </label>
        <input id={uploadId} className="ink-visually-hidden" type="file" accept={ACCEPTED_IMAGE_TYPES} disabled={disabled} onChange={handle} />
      </div>

      {samples.length > 0 && (
        <div className={emphasizeSamples ? "ink-samples ink-samples--emphasized" : "ink-samples"}>
          <h2 className="ink-samples__title">No paper? Try a sample</h2>
          <ul className="ink-samples__list">
            {samples.map((sample) => (
              <li key={sample.id}>
                <button type="button" className="ink-sample" disabled={disabled} onClick={() => onSample(sample)}>
                  <img src={sample.url} alt="" loading="lazy" />
                  <span>{sample.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
