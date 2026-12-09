import { parseMediaType, pickJsonEntry } from '@/generate/services/mediaTypes.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { OpenApiMediaType } from '@/models/OpenApiDocument.js'
import type { ResponseEncoding, TypeReference } from '@/models/ServiceOperation.js'

type ContentEntry = {
  contentType: string
  media: OpenApiMediaType
}

export type ResponseBody = {
  encoding: ResponseEncoding
  type: TypeReference
}

/**
 * Picks the success payload the client can decode.
 * `application/json` wins when it has a schema, otherwise the first `+json` type that has one.
 * Otherwise `text/*` is a string and `application/octet-stream` is a `Blob`.
 * JSON with no schema is `unknown`. No content is an empty `void`.
 * Any other content type stops generation.
 */
export function selectResponseContent(
  content: Record<string, OpenApiMediaType> | undefined,
  enumRegistry?: EnumRegistry,
): ResponseBody {
  if (content === undefined) {
    return emptyBody()
  }

  const entries = Object.entries(content).map(([raw, media]) => ({
    contentType: parseMediaType(raw, 'response'),
    media,
  }))
  if (entries.length === 0) {
    return emptyBody()
  }

  const json = pickJsonEntry(entries)
  if (json?.media.schema !== undefined) {
    return {
      encoding: 'json',
      type: resolveTypeReference(json.media.schema, enumRegistry),
    }
  }

  const text =
    entries.find((entry) => entry.contentType === 'text/plain') ??
    entries.find((entry) => entry.contentType.startsWith('text/'))
  if (text !== undefined) {
    return { encoding: 'text', type: { text: 'string', refs: [] } }
  }

  const binary = entries.find((entry) => entry.contentType === 'application/octet-stream')
  if (binary !== undefined) {
    return { encoding: 'binary', type: { text: 'Blob', refs: [] } }
  }

  if (json !== undefined) {
    return { encoding: 'json', type: { text: 'unknown', refs: [] } }
  }

  throw new Error(`Unsupported response content type: ${uniqueContentTypes(entries)}`)
}

function emptyBody(): ResponseBody {
  return { encoding: 'empty', type: { text: 'void', refs: [] } }
}

function uniqueContentTypes(entries: ContentEntry[]): string {
  const names: string[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    if (seen.has(entry.contentType)) {
      continue
    }
    seen.add(entry.contentType)
    names.push(entry.contentType)
  }
  return names.join(', ')
}
