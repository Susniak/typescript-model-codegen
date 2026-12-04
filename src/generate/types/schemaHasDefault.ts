import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * True when the schema (or an `allOf` / `anyOf` / `oneOf` member) declares `default`.
 * OpenAPI omits those properties from `required`, but the value is always defined.
 */
export function schemaHasDefault(schema: JsonSchema): boolean {
  if (schema.default !== undefined) {
    return true
  }

  const groups = [schema.allOf, schema.anyOf, schema.oneOf]
  return groups.some((group) => group?.some((member) => schemaHasDefault(member)) === true)
}
