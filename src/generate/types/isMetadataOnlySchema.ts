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
 * Validation and annotation keywords that do not change a TypeScript type.
 * Used when an `allOf` member would otherwise become `unknown` and erase the
 * intersection (`number & unknown`). `nullable` is absent on purpose.
 * Query checks stay on {@link isMetadataOnlySchema}, so a constraint-only
 * member still does not make a previously rejected query succeed.
 */
const TYPE_ANNOTATION_KEYS = new Set([
  ...METADATA_KEYS,
  'deprecated',
  'examples',
  'exclusiveMaximum',
  'exclusiveMinimum',
  'externalDocs',
  'maxProperties',
  'maximum',
  'minProperties',
  'minimum',
  'multipleOf',
  'pattern',
  'readOnly',
  'uniqueItems',
  'writeOnly',
  'xml',
])

/**
 * True when a schema member only carries OpenAPI metadata (e.g. `{ default: "todo" }`
 * inside `allOf`) and should be ignored for TypeScript emission.
 */
export function isMetadataOnlySchema(schema: JsonSchema): boolean {
  return Object.keys(schema).every((key) => METADATA_KEYS.has(key))
}

/** True when an `allOf` member only has annotations or validation keywords. */
export function isTypeAnnotationSchema(schema: JsonSchema): boolean {
  return Object.keys(schema).every((key) => TYPE_ANNOTATION_KEYS.has(key))
}
