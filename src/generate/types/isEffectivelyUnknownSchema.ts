import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * True for schemas with no structural type info (often OpenAPI stand-ins for `unknown`).
 */
export function isEffectivelyUnknownSchema(schema: JsonSchema): boolean {
  return (
    schema.$ref === undefined &&
    schema.type === undefined &&
    schema.enum === undefined &&
    schema.const === undefined &&
    schema.oneOf === undefined &&
    schema.anyOf === undefined &&
    schema.allOf === undefined &&
    schema.properties === undefined &&
    schema.items === undefined &&
    schema.additionalProperties === undefined
  )
}
