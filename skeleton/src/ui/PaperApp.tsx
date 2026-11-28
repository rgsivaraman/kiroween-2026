import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SampleInfo } from "../core/api.ts";
import type { ExtractionResult, PaperTypeWithView } from "../core/types.ts";
import type { ApiClient, ClientError } from "./api-client.ts";
import { CorrectionScreen } from "./CorrectionScreen.tsx";
import { prepareImage } from "./image-prep.ts";
import { PhotoCapture } from "./PhotoCapture.tsx";

type Step<Raw, Valid> =
  | { name: "capture" }
  | { name: "reading"; photoUrl: string }
  | { name: "review"; photoUrl: string; result: ExtractionResult<Raw, Valid> }
  | { name: "alive"; value: Valid };

export interface PaperAppProps<Raw, Valid> {
  paperType: PaperTypeWithView<Raw, Valid>;
  api: ApiClient;
  /** Renders the live app once the data is accepted. */
  children(value: Valid, startOver: () => void): ReactNode;
  /** Swappable for tests. Defaults to downscaling to 1600 px JPEG. */
  prepare?: (file: File) => Promise<Blob>;
}

function objectUrl(blob: Blob): string {
  return typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "";
}

function revoke(url: string): void {
  if (url.startsWith("blob:") && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

/** The whole flow: capture → AI reads the photo → user checks it → the app comes alive. */
export function PaperApp<Raw, Valid>({ paperType, api, children, prepare = prepareImage }: PaperAppProps<Raw, Valid>) {
  const [step, setStep] = useState<Step<Raw, Valid>>({ name: "capture" });
  const [samples, setSamples] = useState<SampleInfo[]>([]);
  const [error, setError] = useState<ClientError | undefined>();
  const photoUrlRef = useRef<string>("");

  useEffect(() => {
    let cancelled = false;
    api.listSamples(paperType.id).then((res) => {
      if (!cancelled && res.ok) setSamples(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [api, paperType.id]);

  useEffect(() => () => revoke(photoUrlRef.current), []);

  const setPhotoUrl = (url: string) => {
    revoke(photoUrlRef.current);
    photoUrlRef.current = url;
  };

  async function read(image: Blob, photoUrl: string) {
    setError(undefined);
    setPhotoUrl(photoUrl);
    setStep({ name: "reading", photoUrl });
    const res = await api.extract(paperType.id, image);
    if (res.ok) {
      setStep({ name: "review", photoUrl, result: res.data as ExtractionResult<Raw, Valid> });
    } else {
      setError(res.error);
      setStep({ name: "capture" });
    }
  }

  async function onPhoto(file: File) {
    let image: Blob;
    try {
      image = await prepare(file);
    } catch {
      setError({ error: "unsupported_image_type", message: "That file couldn't be opened as a photo. Try a JPEG, PNG, or WebP image." });
      return;
    }
    await read(image, objectUrl(image));
  }

  async function onSample(sample: SampleInfo) {
    const res = await api.fetchSample(sample);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    // Sent unchanged, so the server can recognise it even when rate limits are hit.
    await read(res.data, sample.url);
  }

  const startOver = () => {
    setPhotoUrl("");
    setError(undefined);
    setStep({ name: "capture" });
  };

  const limited = error?.error === "rate_limited" || error?.error === "daily_cap_reached";

  return (
    <div className="ink-app">
      {step.name === "capture" && (
        <>
          {error && (
            <div className="ink-banner" role="alert">
              {error.message}
            </div>
          )}
          <PhotoCapture samples={samples} onPhoto={onPhoto} onSample={onSample} emphasizeSamples={limited} />
        </>
      )}

      {step.name === "reading" && (
        <div className="ink-reading" role="status" aria-live="polite">
          {step.photoUrl && <img src={step.photoUrl} alt="" className="ink-reading__photo" />}
          <p>Reading the ink…</p>
        </div>
      )}

      {step.name === "review" && (
        <CorrectionScreen
          paperType={paperType}
          photoUrl={step.photoUrl}
          initial={step.result}
          onRetake={startOver}
          onAccept={(value) => setStep({ name: "alive", value })}
        />
      )}

      {step.name === "alive" && children(step.value, startOver)}
    </div>
  );
}
