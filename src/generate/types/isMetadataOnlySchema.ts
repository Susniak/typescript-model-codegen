import type { JsonSchema } from '@/models/JsonSchema.js'

const METADATA_KEYS = new Set([
  'description',
  'title',
  'default',
  'example',
  'format',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'discriminator',
])

/**
 * True when a schema member only carries OpenAPI metadata (e.g. `{ default: "todo" }`
 * inside `allOf`) and should be ignored for TypeScript emission.
 */
export function isMetadataOnlySchema(schema: JsonSchema): boolean {
  return Object.keys(schema).every((key) => METADATA_KEYS.has(key))
}
