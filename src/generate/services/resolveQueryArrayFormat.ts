import { isMetadataOnlySchema } from '@/generate/types/isMetadataOnlySchema.js'
import { resolveRefName } from '@/generate/types/resolveRefName.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { OpenApiParameter } from '@/models/OpenApiDocument.js'

/** `repeat` is `tags=a&tags=b`. `csv` is one comma-separated value. */
export type QueryArrayFormat = 'repeat' | 'csv'

const PRIMITIVE_TYPES = new Set(['string', 'number', 'integer', 'boolean'])

/**
 * How an array query parameter is written.
 * OpenAPI's default for query is `style: form` and `explode: true` (repeated keys).
 * A parameter that is not an array returns `undefined`.
 * Object schemas are rejected: a query field has to be a primitive or an array of primitives.
 */
export function resolveQueryArrayFormat(
  parameter: OpenApiParameter,
  schemas: Record<string, JsonSchema> | undefined,
): QueryArrayFormat | undefined {
  const arraySchema = unwrapArraySchema(parameter.schema, schemas, new Set())
  if (arraySchema === undefined) {
    if (
      parameter.schema !== undefined &&
      schemaIsQueryObject(parameter.schema, schemas, new Set())
    ) {
      throw new Error(
        `Unsupported query parameter "${parameter.name}": object schemas are not supported`,
      )
    }
    return undefined
  }

  const style = parameter.style ?? 'form'
  if (style !== 'form') {
    throw new Error(
      `Unsupported query parameter style for "${parameter.name}": ${style}. Only "form" is supported for arrays`,
    )
  }

  if (!arrayItemsArePrimitives(arraySchema, schemas)) {
    throw new Error(
      `Unsupported query parameter "${parameter.name}": array items must be strings, numbers, or booleans`,
    )
  }

  const explode = parameter.explode ?? true
  return explode ? 'repeat' : 'csv'
}

function unwrapArraySchema(
  schema: JsonSchema | undefined,
  schemas: Record<string, JsonSchema> | undefined,
  seen: Set<string>,
): JsonSchema | undefined {
  if (schema === undefined) {
    return undefined
  }

  if (schema.$ref !== undefined) {
    const target = followSchemaRef(schema.$ref, schemas, seen)
    if (target === undefined) {
      return undefined
    }
    return unwrapArraySchema(target, schemas, seen)
  }

  return isArraySchemaNode(schema) ? schema : undefined
}

function arrayItemsArePrimitives(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
): boolean {
  const companions = schemaTypes(schema).filter((type) => type !== 'null' && type !== 'array')
  if (!companions.every((type) => PRIMITIVE_TYPES.has(type))) {
    return false
  }

  const items = schema.items
  if (items === undefined) {
    return false
  }

  const itemSchemas = Array.isArray(items) ? items : [items]
  if (itemSchemas.length === 0) {
    return false
  }

  const seen = new Set<string>()
  return itemSchemas.every((item) => schemaIsQueryPrimitive(item, schemas, seen))
}

function schemaIsQueryPrimitive(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  seen: Set<string>,
): boolean {
  if (schema.$ref !== undefined) {
    const target = followSchemaRef(schema.$ref, schemas, seen)
    if (target === undefined) {
      return false
    }
    return schemaIsQueryPrimitive(target, schemas, seen)
  }

  if (schema.enum !== undefined) {
    return (
      schema.enum.length > 0 &&
      schema.enum.every(
        (value) =>
          value === null ||
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean',
      )
    )
  }

  if (schema.const !== undefined) {
    const value = schema.const
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
  }

  const union = schema.oneOf ?? schema.anyOf
  if (union !== undefined && union.length > 0) {
    return union.every((member) => schemaIsQueryPrimitive(member, schemas, seen))
  }

  if (schema.allOf !== undefined && schema.allOf.length > 0) {
    const members = schema.allOf.filter((member) => !isMetadataOnlySchema(member))
    if (members.length === 0) {
      return false
    }
    return members.every((member) => schemaIsQueryPrimitive(member, schemas, seen))
  }

  const types = schemaTypes(schema).filter((type) => type !== 'null')
  return types.length > 0 && types.every((type) => PRIMITIVE_TYPES.has(type))
}

function followSchemaRef(
  ref: string,
  schemas: Record<string, JsonSchema> | undefined,
  seen: Set<string>,
): JsonSchema | undefined {
  let name: string
  try {
    name = resolveRefName(ref)
  } catch {
    return undefined
  }
  if (seen.has(name)) {
    return undefined
  }
  const target = schemas?.[name]
  if (target === undefined) {
    return undefined
  }
  seen.add(name)
  return target
}

function schemaIsQueryObject(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  seen: Set<string>,
): boolean {
  if (schema.$ref !== undefined) {
    const target = followSchemaRef(schema.$ref, schemas, seen)
    return target !== undefined && schemaIsQueryObject(target, schemas, seen)
  }

  if (schema.enum !== undefined || schema.const !== undefined) {
    return false
  }

  if (schemaTypes(schema).includes('object')) {
    return true
  }

  const hasFields = schema.properties !== undefined || schema.additionalProperties !== undefined
  const hasConcreteType = schemaTypes(schema).some((type) => type !== 'null')
  if (hasFields && !hasConcreteType) {
    return true
  }

  const unions = [schema.oneOf, schema.anyOf].filter(
    (group): group is JsonSchema[] => group !== undefined && group.length > 0,
  )
  if (unions.some((group) => group.some((member) => schemaIsQueryObject(member, schemas, seen)))) {
    return true
  }

  return (schema.allOf ?? [])
    .filter((member) => !isMetadataOnlySchema(member))
    .some((member) => schemaIsQueryObject(member, schemas, seen))
}

function isArraySchemaNode(schema: JsonSchema): boolean {
  const types = schemaTypes(schema)
  if (types.includes('array')) {
    return true
  }
  return schema.items !== undefined && types.every((type) => type === 'null')
}

function schemaTypes(schema: JsonSchema): string[] {
  if (schema.type === undefined) {
    return []
  }
  return Array.isArray(schema.type) ? schema.type : [schema.type]
}
