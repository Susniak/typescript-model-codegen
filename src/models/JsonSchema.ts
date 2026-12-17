/**
 * Minimal JSON Schema / OpenAPI schema subset used by the type emitter.
 */
export type JsonSchema = {
  $ref?: string
  type?: string | string[]
  enum?: unknown[]
  const?: unknown
  nullable?: boolean
  properties?: Record<string, JsonSchema>
  required?: string[]
  items?: JsonSchema | JsonSchema[]
  additionalProperties?: boolean | JsonSchema
  oneOf?: JsonSchema[]
  anyOf?: JsonSchema[]
  allOf?: JsonSchema[]
  description?: string
  title?: string
  default?: unknown
  example?: unknown
  format?: string
  minLength?: number
  maxLength?: number
  minItems?: number
  maxItems?: number
  minimum?: number
  maximum?: number
  exclusiveMinimum?: number | boolean
  exclusiveMaximum?: number | boolean
  multipleOf?: number
  pattern?: string
  uniqueItems?: boolean
  minProperties?: number
  maxProperties?: number
  readOnly?: boolean
  writeOnly?: boolean
  deprecated?: boolean
  discriminator?: {
    propertyName?: string
    mapping?: Record<string, string>
  }
}
