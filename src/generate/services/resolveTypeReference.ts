import { schemaToTypeExpression } from '@/generate/types/schemaToTypeExpression.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { TypeReference } from '@/models/ServiceOperation.js'

/** Converts a JSON Schema node into an import-aware TypeScript type reference. */
export function resolveTypeReference(
  schema: JsonSchema | undefined,
  enumRegistry?: EnumRegistry,
): TypeReference {
  if (schema === undefined) {
    return { text: 'unknown', refs: [] }
  }

  const expression = schemaToTypeExpression(schema, 0, { enumRegistry })
  return {
    text: expression.text,
    refs: [...expression.refs].sort((a, b) => a.localeCompare(b)),
  }
}
