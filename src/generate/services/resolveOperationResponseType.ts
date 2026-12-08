import { extractJsonContentSchema } from '@/generate/services/extractJsonContentSchema.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { OpenApiResponseOrRef } from '@/models/OpenApiDocument.js'
import type { TypeReference } from '@/models/ServiceOperation.js'

/**
 * Resolves every success (2xx) response into one type.
 * A status with no JSON body, including `204`, contributes `void`.
 * Several success statuses become a union in status-code order (`Pet | void`).
 */
export function resolveOperationResponseType(
  responses: Record<string, OpenApiResponseOrRef> | undefined,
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

  const parts: TypeReference[] = []
  const seen = new Set<string>()

  for (const [status, response] of successEntries) {
    const part = resolveSuccessPart(status, response, enumRegistry)
    if (seen.has(part.text)) {
      continue
    }
    seen.add(part.text)
    parts.push(part)
  }

  const first = parts[0]
  if (first === undefined || parts.length === 1) {
    return first ?? { text: 'void', refs: [] }
  }

  const refs = new Set<string>()
  for (const part of parts) {
    for (const ref of part.refs) {
      refs.add(ref)
    }
  }

  return {
    text: parts.map((part) => wrapUnionMember(part.text)).join(' | '),
    refs: [...refs].sort((a, b) => a.localeCompare(b)),
  }
}

function resolveSuccessPart(
  status: string,
  response: OpenApiResponseOrRef,
  enumRegistry: EnumRegistry | undefined,
): TypeReference {
  if (isOpenApiReference(response)) {
    throw new Error(`Unresolved $ref: ${response.$ref}`)
  }

  if (status === '204') {
    return { text: 'void', refs: [] }
  }

  const schema = extractJsonContentSchema(response.content)
  if (schema === undefined) {
    return { text: 'void', refs: [] }
  }

  return resolveTypeReference(schema, enumRegistry)
}

function wrapUnionMember(text: string): string {
  if (text.includes(' | ') || text.includes(' & ') || text.includes('\n')) {
    return `(${text})`
  }
  return text
}
