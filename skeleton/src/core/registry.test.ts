import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checklistPaperType } from "../test-support/checklist-paper-type.ts";
import { toModelJsonSchema } from "./json-schema.ts";
import { createRegistry, PaperTypeRegistrationError } from "./registry.ts";
import type { PaperType } from "./types.ts";

function paperType(overrides: Partial<PaperType<unknown, unknown>>): PaperType<unknown, unknown> {
  return { ...(checklistPaperType as PaperType<unknown, unknown>), ...overrides };
}

describe("createRegistry", () => {
  it("looks up paper types by id and exposes their JSON Schema", () => {
    const registry = createRegistry([checklistPaperType]);
    const entry = registry.get("checklist");
    expect(entry?.paperType).toBe(checklistPaperType);
    expect(entry?.jsonSchema.type).toBe("object");
    expect(entry?.jsonSchema).not.toHaveProperty("$schema");
    expect(registry.get("nope")).toBeUndefined();
    expect(registry.list()).toHaveLength(1);
  });

  it("throws when an id is registered twice", () => {
    expect(() => createRegistry([checklistPaperType, checklistPaperType])).toThrow(/registered twice/);
  });

  it("throws on ids that aren't URL-safe", () => {
    expect(() => createRegistry([paperType({ id: "Bad Id" })])).toThrow(PaperTypeRegistrationError);
  });

  it("throws when the root schema isn't an object", () => {
    expect(() => createRegistry([paperType({ rawSchema: z.array(z.string()), emptyTemplate: () => [] })])).toThrow(/root schema/);
  });

  it("throws when a property is optional", () => {
    const rawSchema = z.object({ a: z.string(), b: z.string().optional() });
    expect(() => createRegistry([paperType({ rawSchema, emptyTemplate: () => ({ a: "" }) })])).toThrow(/\$\.b is optional/);
  });

  it("throws when the empty template fails the schema", () => {
    expect(() => createRegistry([paperType({ emptyTemplate: () => ({ title: 1 }) })])).toThrow(/emptyTemplate/);
  });
});

describe("toModelJsonSchema", () => {
  it("strips keywords providers reject but keeps fields with the same names", () => {
    const schema = toModelJsonSchema(z.object({ minimum: z.number().int().min(0), pattern: z.string().regex(/a/) }));
    expect(schema).toEqual({
      type: "object",
      properties: { minimum: { type: "integer" }, pattern: { type: "string" } },
      required: ["minimum", "pattern"],
      additionalProperties: false,
    });
  });
});
