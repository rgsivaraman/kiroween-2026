import { findSchemaCompatibilityProblems, toModelJsonSchema, type JsonSchema } from "./json-schema.ts";
import type { AnyPaperType } from "./types.ts";

const ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;

export class PaperTypeRegistrationError extends Error {
  override name = "PaperTypeRegistrationError";
}

export interface RegisteredPaperType<P extends AnyPaperType = AnyPaperType> {
  paperType: P;
  jsonSchema: JsonSchema;
}

export interface Registry<P extends AnyPaperType = AnyPaperType> {
  get(id: string): RegisteredPaperType<P> | undefined;
  list(): RegisteredPaperType<P>[];
}

/**
 * Builds the registry at startup. Throws on duplicate ids, invalid ids,
 * schemas that a provider would reject, or an empty template that fails its own schema.
 */
export function createRegistry<P extends AnyPaperType>(paperTypes: readonly P[]): Registry<P> {
  const byId = new Map<string, RegisteredPaperType<P>>();

  for (const paperType of paperTypes) {
    if (!ID_PATTERN.test(paperType.id)) {
      throw new PaperTypeRegistrationError(
        `Paper type id "${paperType.id}" must be lowercase letters, digits, or dashes, starting with a letter`,
      );
    }
    if (byId.has(paperType.id)) {
      throw new PaperTypeRegistrationError(`Paper type id "${paperType.id}" is registered twice`);
    }

    const jsonSchema = toModelJsonSchema(paperType.rawSchema);
    const problems = findSchemaCompatibilityProblems(jsonSchema);
    if (problems.length > 0) {
      throw new PaperTypeRegistrationError(
        `Paper type "${paperType.id}" has a schema that vision providers can't use:\n- ${problems.join("\n- ")}`,
      );
    }

    const template = paperType.rawSchema.safeParse(paperType.emptyTemplate());
    if (!template.success) {
      throw new PaperTypeRegistrationError(`Paper type "${paperType.id}" has an emptyTemplate that fails rawSchema`);
    }

    byId.set(paperType.id, { paperType, jsonSchema });
  }

  return {
    get: (id) => byId.get(id),
    list: () => [...byId.values()],
  };
}
