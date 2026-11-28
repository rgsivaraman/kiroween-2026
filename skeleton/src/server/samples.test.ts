import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sha256Hex } from "../vision/image.ts";
import { loadSamples } from "./samples.ts";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "ink-samples-"));
  await mkdir(join(root, "checklist"));
  await writeFile(join(root, "checklist", "haunted-list.jpg"), jpeg);
  await writeFile(join(root, "checklist", "haunted-list.expected.json"), '{"title":"x","items":[]}');
  await writeFile(join(root, "checklist", "no-expected.jpg"), jpeg);
  await writeFile(join(root, "checklist", "fake.png"), "not an image");
  await writeFile(join(root, "checklist", "fake.expected.json"), "{}");
});

afterAll(() => rm(root, { recursive: true, force: true }));

describe("loadSamples", () => {
  it("loads images that have an expected file and skips the rest with a warning", async () => {
    const warnings: string[] = [];
    const samples = await loadSamples(root, ["checklist", "missing-dir"], (w) => warnings.push(w));

    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({
      paperTypeId: "checklist",
      id: "haunted-list",
      label: "Haunted list",
      mimeType: "image/jpeg",
      sha256: sha256Hex(jpeg),
      expectedText: '{"title":"x","items":[]}',
    });
    expect(warnings).toEqual([
      "Skipping sample checklist/fake.png: not a JPEG, PNG, or WebP image",
      "Skipping sample checklist/no-expected.jpg: missing no-expected.expected.json",
    ]);
  });
});
