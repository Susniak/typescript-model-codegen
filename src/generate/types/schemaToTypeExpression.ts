import { formatLiteral } from '@/generate/types/formatLiteral.js'
import { formatPropertyKey } from '@/generate/types/formatPropertyKey.js'
import { isEffectivelyUnknownSchema } from '@/generate/types/isEffectivelyUnknownSchema.js'
import { isTypeAnnotationSchema } from '@/generate/types/isMetadataOnlySchema.js'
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

  if (hasComposition(schema)) {
    return renderComposition(schema, indent, options)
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

function hasComposition(schema: JsonSchema): boolean {
  return (
    (schema.allOf !== undefined && schema.allOf.length > 0) ||
    (schema.oneOf !== undefined && schema.oneOf.length > 0) ||
    (schema.anyOf !== undefined && schema.anyOf.length > 0)
  )
}

/**
 * `allOf` / `oneOf` / `anyOf` are intersected with keywords written beside them.
 * A primitive `type` and an object (`properties`, `required`, `additionalProperties`)
 * stay separate so the primitive branch does not drop the object.
 */
function renderComposition(
  schema: JsonSchema,
  indent: number,
  options: SchemaToTypeOptions,
): TypeExpression {
  const parts: TypeExpression[] = []

  if (schema.allOf !== undefined && schema.allOf.length > 0) {
    const allOf = renderAllOf(schema.allOf, indent, options)
    if (allOf !== undefined) {
      parts.push(allOf)
    }
  }
  if (schema.oneOf !== undefined && schema.oneOf.length > 0) {
    parts.push(renderUnion(schema.oneOf, undefined, indent, options))
  }
  if (schema.anyOf !== undefined && schema.anyOf.length > 0) {
    parts.push(renderUnion(schema.anyOf, undefined, indent, options))
  }
  for (const sibling of compositionSiblings(schema)) {
    parts.push(schemaToTypeExpression(sibling, indent, options))
  }

  const nullable = schema.nullable === true || normalizeTypes(schema.type).includes('null')
  if (parts.length === 0) {
    return withNullable({ text: 'unknown', refs: new Set() }, nullable)
  }
  if (parts.length === 1) {
    return withNullable(parts[0]!, nullable)
  }

  const refs = new Set<string>()
  const text = parts
    .map((part) => {
      for (const ref of part.refs) {
        refs.add(ref)
      }
      return maybeWrapIntersectionMember(part.text)
    })
    .join(' & ')
  return withNullable({ text, refs }, nullable)
}

function renderAllOf(
  members: JsonSchema[],
  indent: number,
  options: SchemaToTypeOptions,
): TypeExpression | undefined {
  const structural = members.filter((member) => !isTypeAnnotationSchema(member))
  if (structural.length === 0) {
    return undefined
  }
  if (structural.length === 1) {
    return schemaToTypeExpression(structural[0]!, indent, options)
  }

  const refs = new Set<string>()
  const text = structural
    .map((member) => {
      const part = schemaToTypeExpression(member, indent, options)
      for (const ref of part.refs) {
        refs.add(ref)
      }
      return maybeWrapIntersectionMember(part.text)
    })
    .join(' & ')
  return { text, refs }
}

function compositionSiblings(schema: JsonSchema): JsonSchema[] {
  const siblings: JsonSchema[] = []
  const primitiveTypes = normalizeTypes(schema.type).filter(
    (type) => type !== 'null' && type !== 'object',
  )
  if (primitiveTypes.length === 1) {
    siblings.push({ type: primitiveTypes[0] })
  } else if (primitiveTypes.length > 1) {
    siblings.push({ type: primitiveTypes })
  }

  const properties: Record<string, JsonSchema> = { ...(schema.properties ?? {}) }
  for (const name of schema.required ?? []) {
    if (properties[name] === undefined) {
      properties[name] = {}
    }
  }

  const hasObject = Object.keys(properties).length > 0 || schema.additionalProperties !== undefined
  if (!hasObject && schema.items === undefined) {
    return siblings
  }

  if (hasObject) {
    siblings.push({
      type: 'object',
      ...(Object.keys(properties).length > 0 ? { properties } : {}),
      ...(schema.required !== undefined && schema.required.length > 0
        ? { required: schema.required }
        : {}),
      ...(schema.additionalProperties !== undefined
        ? { additionalProperties: schema.additionalProperties }
        : {}),
    })
  }
  if (schema.items !== undefined) {
    siblings.push({ type: 'array', items: schema.items })
  }
  return siblings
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
  const properties = { ...(schema.properties ?? {}) }
  for (const name of schema.required ?? []) {
    if (properties[name] === undefined) {
      properties[name] = {}
    }
  }
  const required = new Set(schema.required ?? [])
  const propertyNames = Object.keys(properties).sort((a, b) => a.localeCompare(b))
  const pad = '  '.repeat(indent)
  const innerPad = '  '.repeat(indent + 1)

  const lines: string[] = []
  const propertyTypes: string[] = []
  let hasOptionalField = false

  for (const name of propertyNames) {
    const propertySchema = properties[name]!
    const propertyType = schemaToTypeExpression(propertySchema, indent + 1, options)
    for (const ref of propertyType.refs) {
      refs.add(ref)
    }

    propertyTypes.push(propertyType.text)
    const optional = !required.has(name) && !schemaHasDefault(propertySchema)
    if (optional) {
      hasOptionalField = true
    }
    lines.push(`${innerPad}${formatPropertyKey(name)}${optional ? '?' : ''}: ${propertyType.text}`)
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
    const indexType = widenIndexType(valueType.text, propertyTypes, hasOptionalField)
    if (propertyNames.length === 0) {
      return { text: `Record<string, ${indexType}>`, refs }
    }
    lines.push(`${innerPad}[key: string]: ${indexType}`)
  } else if (additional === false && lines.length === 0) {
    return { text: 'Record<string, never>', refs }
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

/**
 * Named fields must be assignable to the index signature.
 * The index becomes a union of the map type and those field types.
 * An optional field contributes `undefined`, because `name?: T` is checked as `T | undefined`.
 * `unknown` already accepts every field, so it stays `unknown`.
 */
function widenIndexType(
  indexType: string,
  propertyTypes: string[],
  includeUndefined = false,
): string {
  if (indexType === 'unknown' || indexType === 'any') {
    return indexType
  }

  const parts: string[] = []
  const add = (text: string): boolean => {
    for (const part of splitTopLevelUnion(text)) {
      if (part === 'unknown' || part === 'any') {
        return true
      }
      if (!parts.includes(part)) {
        parts.push(part)
      }
    }
    return false
  }

  if (add(indexType)) {
    return 'unknown'
  }
  for (const propertyType of propertyTypes) {
    if (add(propertyType)) {
      return 'unknown'
    }
  }
  if (includeUndefined && add('undefined')) {
    return 'unknown'
  }
  if (parts.length === 1) {
    return parts[0]!
  }
  return parts.map((part) => maybeWrapUnionMember(part)).join(' | ')
}

/** Splits `A | B` outside of braces, parens, angle brackets, and quotes. */
function splitTopLevelUnion(text: string): string[] {
  const parts: string[] = []
  let current = ''
  let brace = 0
  let paren = 0
  let angle = 0
  let quote: string | null = null

  const push = (): void => {
    const part = current.trim()
    if (part !== '') {
      parts.push(part)
    }
    current = ''
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!
    if (quote !== null) {
      current += char
      if (char === '\\' && index + 1 < text.length) {
        current += text[index + 1]
        index += 1
        continue
      }
      if (char === quote) {
        quote = null
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '{') brace += 1
    else if (char === '}') brace -= 1
    else if (char === '(') paren += 1
    else if (char === ')') paren -= 1
    else if (char === '<') angle += 1
    else if (char === '>') angle -= 1

    if (
      char === '|' &&
      brace === 0 &&
      paren === 0 &&
      angle === 0 &&
      text[index - 1] === ' ' &&
      text[index + 1] === ' '
    ) {
      current = current.slice(0, -1)
      push()
      index += 1
      continue
    }
    current += char
  }
  push()
  return parts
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
