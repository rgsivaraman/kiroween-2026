import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checklistPaperType, checklistRawSchema } from "../test-support/checklist-paper-type.ts";
import { expectResultInvariants } from "../test-support/result-invariants.ts";
import { evaluate, runPipeline } from "./pipeline.ts";
import type { PaperType } from "./types.ts";

const RUNS = { numRuns: 500 };

/** Text a model might plausibly send back: JSON, fenced JSON, prose, or junk. */
const modelText = fc.oneof(
  fc.jsonValue().map((v) => JSON.stringify(v)),
  fc.jsonValue().map((v) => "```json\n" + JSON.stringify(v) + "\n```"),
  fc.jsonValue().map((v) => "```\n" + JSON.stringify(v, null, 2) + "\n```"),
  fc.string(),
  fc.string({ unit: "binary" }),
  fc.constantFrom("", "null", "undefined", "{", "```", "```json\n```", "NaN", "[]"),
);

const checklistRaw = fc.record({
  title: fc.string(),
  items: fc.array(fc.record({ text: fc.string(), checked: fc.boolean(), confidence: fc.double({ min: 0, max: 1, noNaN: true }) })),
});

describe("runPipeline", () => {
  it("never throws and always follows the status rules, for any model text", () => {
    fc.assert(
      fc.property(modelText, (text) => {
        const result = runPipeline(checklistPaperType, text);
        expectResultInvariants(result);
      }),
      RUNS,
    );
  });

  it("never throws for arbitrary values that look like the schema", () => {
    const nearMiss = fc.record(
      { title: fc.anything(), items: fc.oneof(fc.anything(), fc.array(fc.dictionary(fc.constantFrom("text", "checked", "confidence", "x"), fc.anything()))) },
      { requiredKeys: [] },
    );
    fc.assert(
      fc.property(nearMiss, (value) => {
        expectResultInvariants(evaluate(checklistPaperType, value));
      }),
      RUNS,
    );
  });

  it("round-trips any schema-valid extraction", () => {
    fc.assert(
      fc.property(checklistRaw, (raw) => {
        const result = runPipeline(checklistPaperType, JSON.stringify(raw));
        expect(result.status).not.toBe("rejected");
        expect(result.raw).toEqual(checklistRawSchema.parse(raw));
      }),
      RUNS,
    );
  });
});

describe("evaluate with a misbehaving validator", () => {
  const anySchema = z.object({ n: z.number() });
  const issueLike = fc.oneof(
    fc.record({
      path: fc.array(fc.oneof(fc.string(), fc.nat())),
      severity: fc.constantFrom("error" as const, "uncertain" as const),
      message: fc.string(),
    }),
    fc.anything(),
  );
  const validatorOutput = fc.oneof(
    fc.record({ value: fc.option(fc.anything(), { nil: undefined }), issues: fc.array(issueLike) }, { requiredKeys: ["issues"] }),
    fc.anything(),
  );

  it("keeps the status rules whatever the validator returns", () => {
    fc.assert(
      fc.property(validatorOutput, (output) => {
        const paperType: PaperType<{ n: number }, unknown> = {
          id: "chaos",
          name: "Chaos",
          rawSchema: anySchema,
          prompt: "",
          validate: () => output as never,
          emptyTemplate: () => ({ n: 0 }),
        };
        expectResultInvariants(runPipeline(paperType, '{"n":1}'));
      }),
      RUNS,
    );
  });

  it("returns rejected when the validator throws anything", () => {
    fc.assert(
      fc.property(fc.anything(), (thrown) => {
        const errors: unknown[] = [];
        const paperType: PaperType<{ n: number }, unknown> = {
          id: "thrower",
          name: "Thrower",
          rawSchema: anySchema,
          prompt: "",
          validate: () => {
            throw thrown;
          },
          emptyTemplate: () => ({ n: 0 }),
        };
        const result = runPipeline(paperType, '{"n":1}', (e) => errors.push(e));
        expect(result.status).toBe("rejected");
        expectResultInvariants(result);
        expect(errors).toHaveLength(1);
      }),
      RUNS,
    );
  });
});
