import type { OpenApiReference } from '@/models/OpenApiDocument.js'

/** True when an OpenAPI object is a `$ref` (sibling fields are ignored, as in 3.0). */
export function isOpenApiReference(value: object): value is OpenApiReference {
  return '$ref' in value && typeof value.$ref === 'string'
}
