// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runPipeline } from "../core/pipeline.ts";
import { checklistWithView } from "../test-support/checklist-view.tsx";
import { CorrectionScreen } from "./CorrectionScreen.tsx";

afterEach(cleanup);

function renderScreen(modelText: string) {
  const onAccept = vi.fn();
  const onRetake = vi.fn();
  const initial = runPipeline(checklistWithView, modelText);
  render(<CorrectionScreen paperType={checklistWithView} photoUrl="photo.jpg" initial={initial} onAccept={onAccept} onRetake={onRetake} />);
  return { onAccept, onRetake };
}

const bringToLife = () => screen.getByRole("button", { name: "Bring it to life" });

describe("CorrectionScreen", () => {
  it("disables the button while errors remain, and re-validates locally on edit", () => {
    const { onAccept } = renderScreen(JSON.stringify({ title: "", items: [{ text: "rice", checked: false, confidence: 0.9 }] }));
    expect(bringToLife()).toHaveProperty("disabled", true);
    expect(screen.getByText("The checklist needs a title.")).toBeTruthy();
    expect(screen.getByLabelText("Title").closest("label")?.className).toContain("ink-field--error");

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Groceries" } });

    expect(screen.queryByText("The checklist needs a title.")).toBeNull();
    expect(bringToLife()).toHaveProperty("disabled", false);
    fireEvent.click(bringToLife());
    expect(onAccept).toHaveBeenCalledWith({ title: "Groceries", items: [{ text: "rice", checked: false }] });
  });

  it("highlights uncertain fields but still allows continuing", () => {
    renderScreen(JSON.stringify({ title: "Shop", items: [{ text: "r1ce", checked: false, confidence: 0.2 }] }));
    expect(screen.getByText("Is this what it says?")).toBeTruthy();
    expect(screen.getByLabelText("Item 1").closest("label")?.className).toContain("ink-field--uncertain");
    expect(bringToLife()).toHaveProperty("disabled", false);
  });

  it("offers retake and an empty template when the result is rejected", () => {
    const { onRetake } = renderScreen("the model said something odd");
    expect(screen.getByRole("alert").textContent).toContain("valid JSON");
    expect(screen.queryByRole("button", { name: "Bring it to life" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retake photo" }));
    expect(onRetake).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Start from an empty template" }));
    expect(screen.getByLabelText("Title")).toHaveProperty("value", "");
    expect(bringToLife()).toHaveProperty("disabled", true);
  });
});
