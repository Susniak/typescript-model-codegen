import { isJsonMediaType, parseMediaType, pickJsonEntry } from '@/generate/services/mediaTypes.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { OpenApiMediaType } from '@/models/OpenApiDocument.js'
import type { OperationRequestBody } from '@/models/ServiceOperation.js'

type ContentEntry = {
  contentType: string
  media: OpenApiMediaType
}

/**
 * Picks the request body the client can send.
 * `application/json` wins when it has a schema, otherwise the first `+json` type that has one.
 * Otherwise `text/*` is a string and `application/octet-stream` is a `Blob`.
 * Any other content type stops generation. `multipart/form-data` is not supported yet.
 */
export function selectRequestBody(
  content: Record<string, OpenApiMediaType> | undefined,
  enumRegistry?: EnumRegistry,
): OperationRequestBody | undefined {
  if (content === undefined) {
    return undefined
  }

  const entries = Object.entries(content).map(([raw, media]) => ({
    contentType: normalizeMediaType(raw),
    media,
  }))
  if (entries.length === 0) {
    return undefined
  }

  const json = pickJsonEntry(entries)
  if (json?.media.schema !== undefined) {
    return jsonBody(json.contentType, json.media.schema, enumRegistry)
  }

  const text =
    entries.find((entry) => entry.contentType === 'text/plain') ??
    entries.find((entry) => entry.contentType.startsWith('text/'))
  if (text !== undefined) {
    return { encoding: 'text', contentType: text.contentType, type: { text: 'string', refs: [] } }
  }

  const binary = entries.find((entry) => entry.contentType === 'application/octet-stream')
  if (binary !== undefined) {
    return {
      encoding: 'binary',
      contentType: binary.contentType,
      type: { text: 'Blob', refs: [] },
    }
  }

  const unsupported = entries.filter((entry) => !isJsonMediaType(entry.contentType))
  if (unsupported.length === 0) {
    return undefined
  }

  throw new Error(`Unsupported request body content type: ${uniqueContentTypes(unsupported)}`)
}

function jsonBody(
  contentType: string,
  schema: JsonSchema,
  enumRegistry: EnumRegistry | undefined,
): OperationRequestBody {
  return {
    encoding: 'json',
    contentType,
    type: resolveTypeReference(schema, enumRegistry),
  }
}

function normalizeMediaType(value: string): string {
  return parseMediaType(value, 'request body')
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
