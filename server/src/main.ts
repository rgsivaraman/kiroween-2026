import { fileURLToPath } from "node:url";
import { startServer } from "@inkantation/skeleton/server";
import { paperTypes } from "./paper-types.ts";

const samplesRoot = fileURLToPath(new URL("../../samples", import.meta.url));

try {
  await startServer({ paperTypes, samplesRoot, env: process.env });
} catch (error) {
  // Config errors (missing key, bad number) stop the server before it listens.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
