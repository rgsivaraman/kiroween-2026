import { z } from "zod";

export type JsonSchema = { [key: string]: unknown };

/**
 * Keywords that some providers reject or ignore in structured-output mode.
 * They are removed from the schema sent to the model. The pipeline still
 * enforces them, because it parses model output with the original zod schema.
 */
const STRIPPED_KEYWORDS = new Set([
  "$schema",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "pattern",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minProperties",
  "maxProperties",
]);

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node === null || typeof node !== "object") return node;
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(node)) {
    if (STRIPPED_KEYWORDS.has(key)) continue;
    // Keys inside "properties" are field names, not keywords, so keep them all.
    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      out[key] = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, strip(v)]));
    } else {
      out[key] = strip(value);
    }
  }
  return out;
}

/** JSON Schema for the model, generated from the zod schema. Never written by hand. */
export function toModelJsonSchema(schema: z.ZodType): JsonSchema {
  return strip(z.toJSONSchema(schema)) as JsonSchema;
}

/**
 * Problems that would make the schema unusable with at least one provider:
 * the root must be an object, and every object must list all its properties
 * as required and disallow extra properties.
 */
export function findSchemaCompatibilityProblems(schema: JsonSchema): string[] {
  const problems: string[] = [];
  if (schema.type !== "object") problems.push("root schema must be an object");

  const visit = (node: unknown, where: string): void => {
    if (Array.isArray(node)) {
      node.forEach((child, i) => visit(child, `${where}[${i}]`));
      return;
    }
    if (node === null || typeof node !== "object") return;
    const obj = node as JsonSchema;
    if (obj.type === "object" && obj.properties && typeof obj.properties === "object") {
      const keys = Object.keys(obj.properties);
      const required = new Set(Array.isArray(obj.required) ? obj.required : []);
      for (const key of keys) {
        if (!required.has(key)) {
          problems.push(`${where}.${key} is optional; use .nullable() instead of .optional()`);
        }
      }
      if (obj.additionalProperties !== false) {
        problems.push(`${where} must not allow additional properties`);
      }
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key === "properties" && value && typeof value === "object") {
        for (const [prop, child] of Object.entries(value)) visit(child, `${where}.${prop}`);
      } else if (typeof value === "object") {
        visit(value, `${where}.${key}`);
      }
    }
  };
  visit(schema, "$");
  return problems;
}
