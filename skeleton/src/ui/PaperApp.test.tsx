// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SampleInfo } from "../core/api.ts";
import { runPipeline } from "../core/pipeline.ts";
import { checklistWithView } from "../test-support/checklist-view.tsx";
import type { ApiClient } from "./api-client.ts";
import { PaperApp } from "./PaperApp.tsx";

afterEach(cleanup);

const sample: SampleInfo = { id: "groceries", label: "Groceries", url: "/api/paper-types/checklist/samples/groceries/image" };
const okText = JSON.stringify({ title: "Groceries", items: [{ text: "rice", checked: true, confidence: 0.9 }] });

function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    listSamples: async () => ({ ok: true, data: [sample] }),
    fetchSample: async () => ({ ok: true, data: new Blob(["sample-bytes"]) }),
    extract: async () => ({ ok: true, data: runPipeline(checklistWithView, okText) }),
    ...overrides,
  };
}

function renderApp(api: ApiClient, prepare = vi.fn(async (f: File) => f as Blob)) {
  render(
    <PaperApp paperType={checklistWithView} api={api} prepare={prepare}>
      {(value) => <p>Alive: {value.title}</p>}
    </PaperApp>,
  );
  return { prepare };
}

describe("PaperApp", () => {
  it("goes from sample to review to the live app", async () => {
    const extract = vi.fn(fakeApi().extract);
    renderApp(fakeApi({ extract }));

    fireEvent.click(await screen.findByRole("button", { name: /Groceries/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Bring it to life" }));

    expect(screen.getByText("Alive: Groceries")).toBeTruthy();
    // The sample is uploaded as fetched, without downscaling.
    expect(await (extract.mock.calls[0]![1] as Blob).text()).toBe("sample-bytes");
  });

  it("downscales photos the user picks before uploading", async () => {
    const prepared = new Blob(["small"]);
    const extract = vi.fn(fakeApi().extract);
    const { prepare } = renderApp(fakeApi({ extract }), vi.fn(async () => prepared));

    const file = new File(["big"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Upload a photo"), { target: { files: [file] } });

    await screen.findByRole("button", { name: "Bring it to life" });
    expect(prepare).toHaveBeenCalledWith(file);
    expect(extract.mock.calls[0]![1]).toBe(prepared);
  });

  it("explains rate limits and points to the sample photos", async () => {
    const message = "You've reached the hourly limit. You can still try the sample photos.";
    renderApp(fakeApi({ extract: async () => ({ ok: false, error: { error: "rate_limited", message, status: 429 } }) }));

    const file = new File(["x"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Take a photo"), { target: { files: [file] } });

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    await waitFor(() => expect(document.querySelector(".ink-samples--emphasized")).not.toBeNull());
  });

  it("offers the rear camera on the take-a-photo input", () => {
    renderApp(fakeApi());
    const camera = screen.getByLabelText("Take a photo");
    expect(camera.getAttribute("capture")).toBe("environment");
    expect(camera.getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
    expect(screen.getByLabelText("Upload a photo").hasAttribute("capture")).toBe(false);
  });
});
