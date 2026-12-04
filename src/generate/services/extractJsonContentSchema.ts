import type { OpenApiMediaType } from '@/models/OpenApiDocument.js'
import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * Picks the JSON Schema from OpenAPI media content, preferring `application/json`.
 */
export function extractJsonContentSchema(
  content: Record<string, OpenApiMediaType> | undefined,
): JsonSchema | undefined {
  if (content === undefined) {
    return undefined
  }

  const json = content['application/json']
  if (json?.schema !== undefined) {
    return json.schema
  }

  for (const mediaType of Object.values(content)) {
    if (mediaType.schema !== undefined) {
      return mediaType.schema
    }
  }

  return undefined
}
