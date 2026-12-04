import { formatLiteral } from '@/generate/types/formatLiteral.js'
import { formatPropertyKey } from '@/generate/types/formatPropertyKey.js'
import { isEffectivelyUnknownSchema } from '@/generate/types/isEffectivelyUnknownSchema.js'
import { isMetadataOnlySchema } from '@/generate/types/isMetadataOnlySchema.js'
import { lookupEnumTypeName } from '@/generate/types/lookupEnumTypeName.js'
import { resolveRefName } from '@/generate/types/resolveRefName.js'
import { schemaHasDefault } from '@/generate/types/schemaHasDefault.js'
import type { SchemaToTypeOptions } from '@/generate/types/schemaToTypeOptions.js'
import type { JsonSchema } from '@/models/JsonSchema.js'

export type TypeExpression = {
  /** TypeScript type text (may be multi-line for objects). */
  text: string
  /** Named schemas referenced via `$ref` or extracted enums. */
  refs: Set<string>
}

/**
 * Converts a JSON Schema node into a TypeScript type expression.
 */
export function schemaToTypeExpression(
  schema: JsonSchema,
  indent = 0,
  options: SchemaToTypeOptions = {},
): TypeExpression {
  const refs = new Set<string>()

  if (schema.$ref !== undefined) {
    const name = resolveRefName(schema.$ref)
    refs.add(name)
    return withNullable({ text: name, refs }, schema.nullable)
  }

  const enumValues =
    schema.enum !== undefined && schema.enum.length > 0
      ? schema.enum
      : schema.const !== undefined
        ? [schema.const]
        : undefined

  if (enumValues !== undefined) {
    const enumName = lookupEnumTypeName(options.enumRegistry, enumValues)
    if (enumName !== undefined && enumName !== options.selfName) {
      refs.add(enumName)
      return withNullable({ text: enumName, refs }, schema.nullable)
    }

    const text = enumValues.map((value) => formatLiteral(value)).join(' | ')
    return withNullable({ text, refs }, schema.nullable)
  }

  if (schema.oneOf !== undefined && schema.oneOf.length > 0) {
    return renderUnion(schema.oneOf, schema.nullable, indent, options)
  }

  if (schema.anyOf !== undefined && schema.anyOf.length > 0) {
    return renderUnion(schema.anyOf, schema.nullable, indent, options)
  }

  if (schema.allOf !== undefined && schema.allOf.length > 0) {
    const members = schema.allOf.filter((member) => !isMetadataOnlySchema(member))
    if (members.length === 0) {
      return withNullable({ text: 'unknown', refs }, schema.nullable)
    }
    if (members.length === 1) {
      return withNullable(schemaToTypeExpression(members[0]!, indent, options), schema.nullable)
    }

    const parts = members.map((member) => {
      const part = schemaToTypeExpression(member, indent, options)
      for (const ref of part.refs) {
        refs.add(ref)
      }
      return maybeWrapIntersectionMember(part.text)
    })

    return withNullable({ text: parts.join(' & '), refs }, schema.nullable)
  }

  if (isEffectivelyUnknownSchema(schema)) {
    return withNullable({ text: 'unknown', refs }, schema.nullable)
  }

  const types = normalizeTypes(schema.type)
  const nonNullTypes = types.filter((type) => type !== 'null')
  const impliedNullable = types.includes('null') || schema.nullable === true

  if (nonNullTypes.length === 0) {
    if (schema.properties !== undefined || schema.additionalProperties !== undefined) {
      return withNullable(renderObject(schema, indent, refs, options), impliedNullable)
    }
    if (types.includes('null')) {
      return { text: 'null', refs }
    }
    return withNullable({ text: 'unknown', refs }, impliedNullable)
  }

  if (nonNullTypes.length > 1) {
    const parts = nonNullTypes.map((type) => {
      const part = schemaToTypeExpression({ ...schema, type, nullable: undefined }, indent, options)
      for (const ref of part.refs) {
        refs.add(ref)
      }
      return maybeWrapUnionMember(part.text)
    })
    const text = parts.join(' | ')
    return { text: impliedNullable ? `${text} | null` : text, refs }
  }

  const type = nonNullTypes[0]!

  switch (type) {
    case 'string':
      return withNullable({ text: 'string', refs }, impliedNullable)
    case 'boolean':
      return withNullable({ text: 'boolean', refs }, impliedNullable)
    case 'integer':
    case 'number':
      return withNullable({ text: 'number', refs }, impliedNullable)
    case 'array':
      return withNullable(renderArray(schema, indent, refs, options), impliedNullable)
    case 'object':
      return withNullable(renderObject(schema, indent, refs, options), impliedNullable)
    default:
      return withNullable({ text: 'unknown', refs }, impliedNullable)
  }
}

function renderUnion(
  members: JsonSchema[],
  nullable: boolean | undefined,
  indent: number,
  options: SchemaToTypeOptions,
): TypeExpression {
  const refs = new Set<string>()
  const parts = members.map((member) => {
    const part = schemaToTypeExpression(member, indent, options)
    for (const ref of part.refs) {
      refs.add(ref)
    }
    return maybeWrapUnionMember(part.text)
  })

  return withNullable({ text: parts.join(' | '), refs }, nullable)
}

function renderArray(
  schema: JsonSchema,
  indent: number,
  refs: Set<string>,
  options: SchemaToTypeOptions,
): TypeExpression {
  const items = schema.items

  if (items === undefined) {
    return { text: 'unknown[]', refs }
  }

  if (Array.isArray(items)) {
    const tupleParts = items.map((item) => {
      const part = schemaToTypeExpression(item, indent, options)
      for (const ref of part.refs) {
        refs.add(ref)
      }
      return part.text
    })
    return { text: `[${tupleParts.join(', ')}]`, refs }
  }

  const item = schemaToTypeExpression(items, indent, options)
  for (const ref of item.refs) {
    refs.add(ref)
  }

  if (needsParenthesesForArrayItem(item.text)) {
    return { text: `Array<${item.text}>`, refs }
  }

  return { text: `${item.text}[]`, refs }
}

function renderObject(
  schema: JsonSchema,
  indent: number,
  refs: Set<string>,
  options: SchemaToTypeOptions,
): TypeExpression {
  const properties = schema.properties ?? {}
  const required = new Set(schema.required ?? [])
  const propertyNames = Object.keys(properties).sort((a, b) => a.localeCompare(b))
  const pad = '  '.repeat(indent)
  const innerPad = '  '.repeat(indent + 1)

  const lines: string[] = []

  for (const name of propertyNames) {
    const propertySchema = properties[name]!
    const propertyType = schemaToTypeExpression(propertySchema, indent + 1, options)
    for (const ref of propertyType.refs) {
      refs.add(ref)
    }

    const optionalMark = required.has(name) || schemaHasDefault(propertySchema) ? '' : '?'
    lines.push(`${innerPad}${formatPropertyKey(name)}${optionalMark}: ${propertyType.text}`)
  }

  const additional = schema.additionalProperties
  if (additional === true) {
    if (propertyNames.length === 0) {
      return { text: 'Record<string, unknown>', refs }
    }
    lines.push(`${innerPad}[key: string]: unknown`)
  } else if (additional !== undefined && additional !== false) {
    const valueSchema = isEffectivelyUnknownSchema(additional) ? {} : additional
    const valueType = schemaToTypeExpression(valueSchema, indent + 1, options)
    for (const ref of valueType.refs) {
      refs.add(ref)
    }
    if (propertyNames.length === 0) {
      return { text: `Record<string, ${valueType.text}>`, refs }
    }
    lines.push(`${innerPad}[key: string]: ${valueType.text}`)
  }

  if (lines.length === 0) {
    return { text: 'Record<string, unknown>', refs }
  }

  return {
    text: `{\n${lines.join('\n')}\n${pad}}`,
    refs,
  }
}

function withNullable(expression: TypeExpression, nullable: boolean | undefined): TypeExpression {
  if (nullable !== true) {
    return expression
  }

  if (expression.text === 'null' || /(^|\| )null$/.test(expression.text)) {
    return expression
  }

  return {
    text: `${maybeWrapUnionMember(expression.text)} | null`,
    refs: expression.refs,
  }
}

function normalizeTypes(type: string | string[] | undefined): string[] {
  if (type === undefined) {
    return []
  }
  return Array.isArray(type) ? type : [type]
}

function maybeWrapUnionMember(text: string): string {
  if (text.includes(' | ') || text.includes(' & ')) {
    return `(${text})`
  }
  return text
}

function maybeWrapIntersectionMember(text: string): string {
  if (text.includes(' | ')) {
    return `(${text})`
  }
  return text
}

function needsParenthesesForArrayItem(text: string): boolean {
  return text.includes(' | ') || text.includes(' & ') || text.includes('\n')
}
