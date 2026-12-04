import { extractJsonContentSchema } from '@/generate/services/extractJsonContentSchema.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { OpenApiResponse } from '@/models/OpenApiDocument.js'
import type { TypeReference } from '@/models/ServiceOperation.js'

/**
 * Resolves the success (2xx) response type. `204` / empty success → `void`.
 */
export function resolveOperationResponseType(
  responses: Record<string, OpenApiResponse> | undefined,
  enumRegistry?: EnumRegistry,
): TypeReference {
  if (responses === undefined) {
    return { text: 'unknown', refs: [] }
  }

  const successEntries = Object.entries(responses)
    .filter(([status]) => /^2\d\d$/.test(status))
    .sort(([a], [b]) => a.localeCompare(b))

  if (successEntries.length === 0) {
    return { text: 'unknown', refs: [] }
  }

  for (const [status, response] of successEntries) {
    if (status === '204') {
      return { text: 'void', refs: [] }
    }

    const schema = extractJsonContentSchema(response.content)
    if (schema !== undefined) {
      return resolveTypeReference(schema, enumRegistry)
    }
  }

  return { text: 'void', refs: [] }
}
