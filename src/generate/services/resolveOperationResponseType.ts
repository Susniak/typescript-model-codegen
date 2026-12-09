import { selectResponseContent } from '@/generate/services/selectResponseContent.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { OpenApiResponseOrRef } from '@/models/OpenApiDocument.js'
import type { ResponseEncoding, TypeReference } from '@/models/ServiceOperation.js'

export type ResolvedResponseType = TypeReference & {
  /** Decoders needed for the success statuses, in the order those statuses were applied. */
  encodings: ResponseEncoding[]
}

/**
 * Resolves every success response into one type.
 * Numeric `2xx` statuses and the range `2XX` are successes.
 * A status with no body, including `204`, contributes `void`.
 * Several success statuses become a union in status-code order (`Pet | void`).
 * When nothing in that set is documented, `default` is the success body.
 * A documented success leaves `default` out of the union.
 */
export function resolveOperationResponseType(
  responses: Record<string, OpenApiResponseOrRef> | undefined,
  enumRegistry?: EnumRegistry,
): ResolvedResponseType {
  if (responses === undefined) {
    return unknownResponse()
  }

  const successEntries = Object.entries(responses)
    .filter(([status]) => isSuccessStatus(status))
    .sort(([a], [b]) => a.localeCompare(b))

  const entries =
    successEntries.length > 0
      ? successEntries
      : responses.default !== undefined
        ? [['default', responses.default] as const]
        : []

  if (entries.length === 0) {
    return unknownResponse()
  }

  const parts: TypeReference[] = []
  const encodings: ResponseEncoding[] = []
  const seen = new Set<string>()

  for (const [status, response] of entries) {
    const part = resolveSuccessPart(status, response, enumRegistry)
    if (!encodings.includes(part.encoding)) {
      encodings.push(part.encoding)
    }
    if (seen.has(part.type.text)) {
      continue
    }
    seen.add(part.type.text)
    parts.push(part.type)
  }

  const first = parts[0]
  if (first === undefined || parts.length === 1) {
    return { ...(first ?? { text: 'void', refs: [] }), encodings }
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
    encodings,
  }
}

function resolveSuccessPart(
  status: string,
  response: OpenApiResponseOrRef,
  enumRegistry: EnumRegistry | undefined,
): ReturnType<typeof selectResponseContent> {
  if (isOpenApiReference(response)) {
    throw new Error(`Unresolved $ref: ${response.$ref}`)
  }

  if (status === '204') {
    return { encoding: 'empty', type: { text: 'void', refs: [] } }
  }

  return selectResponseContent(response.content, enumRegistry)
}

function unknownResponse(): ResolvedResponseType {
  return { text: 'unknown', refs: [], encodings: ['json', 'empty'] }
}

/** `200`–`299`, plus the OpenAPI range status `2XX`. */
function isSuccessStatus(status: string): boolean {
  return /^2\d\d$/.test(status) || /^2[Xx]{2}$/.test(status)
}

function wrapUnionMember(text: string): string {
  if (text.includes(' | ') || text.includes(' & ') || text.includes('\n')) {
    return `(${text})`
  }
  return text
}
