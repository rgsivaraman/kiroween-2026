import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256Hex, sniffImageType } from "../vision/image.ts";
import type { SampleFixture } from "../vision/mock.ts";

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

function toLabel(id: string): string {
  const words = id.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Loads samples/<paperTypeId>/<name>.<jpg|png|webp> with sibling <name>.expected.json.
 * Images without an expected file are skipped with a warning, since the mock provider
 * and accuracy tests need both.
 */
export async function loadSamples(
  samplesRoot: string,
  paperTypeIds: readonly string[],
  warn: (message: string) => void = () => {},
): Promise<SampleFixture[]> {
  const fixtures: SampleFixture[] = [];
  for (const paperTypeId of paperTypeIds) {
    const dir = join(samplesRoot, paperTypeId);
    let files: string[];
    try {
      files = await readdir(dir);
    } catch {
      continue;
    }
    for (const fileName of files.filter((f) => IMAGE_EXTENSIONS.test(f)).sort()) {
      const id = fileName.replace(IMAGE_EXTENSIONS, "");
      const expectedName = `${id}.expected.json`;
      if (!files.includes(expectedName)) {
        warn(`Skipping sample ${paperTypeId}/${fileName}: missing ${expectedName}`);
        continue;
      }
      const bytes = new Uint8Array(await readFile(join(dir, fileName)));
      const mimeType = sniffImageType(bytes);
      if (!mimeType) {
        warn(`Skipping sample ${paperTypeId}/${fileName}: not a JPEG, PNG, or WebP image`);
        continue;
      }
      fixtures.push({
        paperTypeId,
        id,
        label: toLabel(id),
        fileName,
        mimeType,
        bytes,
        sha256: sha256Hex(bytes),
        expectedText: await readFile(join(dir, expectedName), "utf8"),
      });
    }
  }
  return fixtures;
}
