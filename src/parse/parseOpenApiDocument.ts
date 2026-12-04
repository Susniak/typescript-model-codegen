import type { OpenApiDocument } from '@/models/OpenApiDocument.js'

/**
 * Parses and lightly validates OpenAPI JSON into the generator document model.
 */
export function parseOpenApiDocument(rawJson: string): OpenApiDocument {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson) as unknown
  } catch {
    throw new Error('OpenAPI input is not valid JSON')
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OpenAPI document must be a JSON object')
  }

  const doc = parsed as Record<string, unknown>

  if (typeof doc.openapi !== 'string' || doc.openapi === '') {
    throw new Error('OpenAPI document is missing string field "openapi"')
  }

  if (doc.info === null || typeof doc.info !== 'object' || Array.isArray(doc.info)) {
    throw new Error('OpenAPI document is missing object field "info"')
  }

  const info = doc.info as Record<string, unknown>
  if (typeof info.title !== 'string' || typeof info.version !== 'string') {
    throw new Error('OpenAPI info must include string "title" and "version"')
  }

  return {
    openapi: doc.openapi,
    info: {
      title: info.title,
      version: info.version,
    },
    paths: isRecord(doc.paths) ? (doc.paths as OpenApiDocument['paths']) : undefined,
    components: isRecord(doc.components)
      ? (doc.components as OpenApiDocument['components'])
      : undefined,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
