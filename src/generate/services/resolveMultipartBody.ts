import { schemaToTypeExpression } from '@/generate/types/schemaToTypeExpression.js'
import type { TypeExpression } from '@/generate/types/schemaToTypeExpression.js'
import { isMetadataOnlySchema } from '@/generate/types/isMetadataOnlySchema.js'
import { resolveRefName } from '@/generate/types/resolveRefName.js'
import { schemaHasDefault } from '@/generate/types/schemaHasDefault.js'
import { formatPropertyKey } from '@/generate/types/formatPropertyKey.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { OpenApiEncoding, OpenApiMediaType } from '@/models/OpenApiDocument.js'
import type { TypeReference } from '@/models/ServiceOperation.js'

type FieldKind = 'text' | 'blob' | 'json' | 'text-array' | 'blob-array' | 'json-array'

type CollectedObject = {
  properties: Map<string, JsonSchema>
  requiredNames: string[]
}

type FormField = {
  name: string
  optional: boolean
  type: TypeExpression
  csv: boolean
}

export type ResolvedMultipartBody = {
  type: TypeReference
  /** Array fields sent as one comma-separated part. */
  commaSeparatedFields: string[]
}

/**
 * Types a `multipart/form-data` body and records arrays that use `explode: false`.
 * The schema must be an object with named properties. `format: binary` is a `Blob`.
 * A bare `$ref` with no binary fields stays that named type.
 */
export function resolveMultipartBody(
  media: OpenApiMediaType,
  enumRegistry: EnumRegistry | undefined,
  schemas: Record<string, JsonSchema> | undefined,
): ResolvedMultipartBody {
  if (media.schema === undefined) {
    throw multipartError('schema is required')
  }

  const collected: CollectedObject = { properties: new Map(), requiredNames: [] }
  collectObject(media.schema, schemas, new Set(), collected)
  if (collected.properties.size === 0) {
    throw multipartError('schema must be an object with properties')
  }

  const required = new Set<string>()
  for (const name of collected.requiredNames) {
    if (!collected.properties.has(name)) {
      throw multipartError(`property "${name}" is required but has no schema`)
    }
    required.add(name)
  }
  for (const [name, property] of collected.properties) {
    if (schemaHasDefault(property)) {
      required.add(name)
    }
  }

  const encoding = readEncodingMap(media.encoding)
  for (const name of Object.keys(encoding)) {
    if (!collected.properties.has(name)) {
      throw fieldError(name, 'encoding has no matching property')
    }
  }

  const names = [...collected.properties.keys()].sort((left, right) => left.localeCompare(right))
  const fields: FormField[] = []
  let rewritten = false

  for (const name of names) {
    const property = collected.properties.get(name)!
    const kind = classify(property, name, schemas, new Set())
    const csv = readFieldEncoding(name, encoding[name], kind)
    if (kind === 'blob' || kind === 'blob-array') {
      rewritten = true
      fields.push({
        name,
        optional: !required.has(name),
        type: blobType(property, kind, schemas),
        csv,
      })
      continue
    }

    assertNoBinary(property, name, schemas, new Set())
    const expression = schemaToTypeExpression(property, 0, { enumRegistry })
    fields.push({
      name,
      optional: !required.has(name),
      type: { text: compactTypeText(expression.text), refs: expression.refs },
      csv,
    })
  }

  const commaSeparatedFields = fields.filter((field) => field.csv).map((field) => field.name)
  if (media.schema.$ref !== undefined && !rewritten) {
    return { type: resolveTypeReference(media.schema, enumRegistry), commaSeparatedFields }
  }

  return { type: inlineObjectType(fields), commaSeparatedFields }
}

function collectObject(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
  into: CollectedObject,
): void {
  if (isIgnorableMultipartMember(schema)) {
    return
  }

  if (schema.nullable === true || schemaTypes(schema).includes('null')) {
    throw multipartError('nullable schemas are not supported')
  }

  if ((schema.oneOf?.length ?? 0) > 0 || (schema.anyOf?.length ?? 0) > 0) {
    throw multipartError('oneOf and anyOf are not supported')
  }

  if (schema.$ref !== undefined) {
    withSchemaRef(schema.$ref, schemas, stack, (target) => {
      collectObject(target, schemas, stack, into)
    })
    return
  }

  for (const member of schema.allOf ?? []) {
    collectObject(member, schemas, stack, into)
  }

  const types = nonNullTypes(schema)
  const contributesObject =
    types.includes('object') ||
    schema.properties !== undefined ||
    schema.additionalProperties !== undefined ||
    (schema.required?.length ?? 0) > 0
  if (types.some((type) => type !== 'object')) {
    throw multipartError('schema must be an object with properties')
  }
  if (!contributesObject) {
    return
  }

  if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) {
    throw multipartError('additionalProperties are not supported')
  }

  for (const [name, property] of Object.entries(schema.properties ?? {})) {
    if (into.properties.has(name)) {
      throw multipartError(`property "${name}" is declared more than once`)
    }
    into.properties.set(name, property)
  }
  for (const name of schema.required ?? []) {
    into.requiredNames.push(name)
  }
}

function classify(
  schema: JsonSchema,
  fieldName: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): FieldKind {
  const kind = classifyShape(schema, fieldName, schemas, stack)
  if (
    kind === 'text' &&
    hasBinaryFormat(schema) &&
    schemaIsString(schema, schemas, new Set(stack))
  ) {
    return 'blob'
  }
  return kind
}

function classifyShape(
  schema: JsonSchema,
  fieldName: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): FieldKind {
  if (schema.$ref !== undefined) {
    return withSchemaRef(schema.$ref, schemas, stack, (target) =>
      classify(target, fieldName, schemas, stack),
    )
  }

  if (schema.enum !== undefined || schema.const !== undefined) {
    return 'text'
  }

  const union = schema.oneOf ?? schema.anyOf
  if (union !== undefined && union.length > 0) {
    return singleKind(union, fieldName, schemas, stack)
  }

  const structural = (schema.allOf ?? []).filter((member) => !isIgnorableMultipartMember(member))
  if (structural.length > 0) {
    return singleKind(structural, fieldName, schemas, stack)
  }

  if (isBinarySchema(schema)) {
    return 'blob'
  }

  const types = nonNullTypes(schema)
  const arrayLike = types.includes('array') || (schema.items !== undefined && types.length === 0)
  const objectLike =
    types.includes('object') ||
    schema.properties !== undefined ||
    schema.additionalProperties !== undefined
  if (arrayLike && objectLike) {
    throw fieldError(fieldName, 'mixed shapes are not supported')
  }
  if (arrayLike) {
    return arrayKind(schema, fieldName, schemas, stack)
  }
  if (objectLike) {
    return 'json'
  }
  if (types.length > 0 && types.every((type) => isPrimitiveType(type))) {
    return 'text'
  }

  throw fieldError(fieldName, 'schema has no type')
}

function singleKind(
  members: JsonSchema[],
  fieldName: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): FieldKind {
  const kinds = members.map((member) => classify(member, fieldName, schemas, stack))
  const distinct = new Set(kinds)
  if (distinct.size !== 1) {
    throw fieldError(fieldName, 'mixed shapes are not supported')
  }
  return kinds[0]!
}

function arrayKind(
  schema: JsonSchema,
  fieldName: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): FieldKind {
  if (Array.isArray(schema.items)) {
    throw fieldError(fieldName, 'tuple items are not supported')
  }
  if (schema.items === undefined) {
    throw fieldError(fieldName, 'array items are required')
  }

  const itemKind = classify(schema.items, fieldName, schemas, stack)
  switch (itemKind) {
    case 'text':
      return 'text-array'
    case 'blob':
      return 'blob-array'
    case 'json':
      return 'json-array'
    default:
      throw fieldError(fieldName, 'nested arrays are not supported')
  }
}

function readFieldEncoding(
  name: string,
  encoding: OpenApiEncoding | undefined,
  kind: FieldKind,
): boolean {
  if (encoding === undefined) {
    return false
  }
  if (encoding === null || typeof encoding !== 'object' || Array.isArray(encoding)) {
    throw fieldError(name, 'encoding must be an object')
  }

  if (encoding.headers !== undefined && encoding.headers !== null) {
    if (typeof encoding.headers !== 'object' || Array.isArray(encoding.headers)) {
      throw fieldError(name, 'part headers are not supported')
    }
    if (Object.keys(encoding.headers).length > 0) {
      throw fieldError(name, 'part headers are not supported')
    }
  }
  if (encoding.allowReserved === true) {
    throw fieldError(name, 'allowReserved is not supported')
  }
  if (encoding.style !== undefined && encoding.style !== 'form') {
    throw fieldError(name, `style "${encoding.style}" is not supported`)
  }

  assertFieldContentType(name, encoding.contentType, kind)

  if (encoding.explode === false) {
    if (kind === 'text-array') {
      return true
    }
    throw fieldError(
      name,
      'explode: false is only supported for arrays of strings, numbers, or booleans',
    )
  }

  return false
}

/**
 * A file part keeps the `Blob` type. `encoding.contentType` on a file is not written
 * onto the part, unless it asks for JSON or text, which would change the bytes.
 * Every other field must use its default part type, or omit `contentType`.
 */
function assertFieldContentType(
  name: string,
  contentType: string | undefined,
  kind: FieldKind,
): void {
  if (contentType === undefined) {
    return
  }

  if (kind === 'blob' || kind === 'blob-array') {
    const conflicts = contentType.split(',').some((part) => {
      const base = part.split(';')[0]?.trim().toLowerCase() ?? ''
      return base === 'application/json' || base.endsWith('+json') || base.startsWith('text/')
    })
    if (conflicts) {
      throw fieldError(name, `content type "${contentType}" is not supported`)
    }
    return
  }

  const expected = kind === 'json' || kind === 'json-array' ? 'application/json' : 'text/plain'
  const base = contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (base !== expected || contentType.includes(',')) {
    throw fieldError(name, `content type "${contentType}" is not supported`)
  }
}

function blobType(
  schema: JsonSchema,
  kind: 'blob' | 'blob-array',
  schemas: Record<string, JsonSchema> | undefined,
): TypeExpression {
  if (kind === 'blob') {
    return {
      text: isNullableSchema(schema, schemas, new Set()) ? 'Blob | null' : 'Blob',
      refs: new Set(),
    }
  }

  const arraySchema = unwrapArraySchema(schema, schemas, new Set())
  const items = arraySchema.items
  const itemSchema = items === undefined || Array.isArray(items) ? undefined : items
  const itemText =
    itemSchema !== undefined && isNullableSchema(itemSchema, schemas, new Set())
      ? '(Blob | null)[]'
      : 'Blob[]'
  return {
    text: isNullableSchema(schema, schemas, new Set()) ? `${itemText} | null` : itemText,
    refs: new Set(),
  }
}

function inlineObjectType(fields: FormField[]): TypeReference {
  const refs = new Set<string>()
  const parts = fields.map((field) => {
    for (const ref of field.type.refs) {
      refs.add(ref)
    }
    return `${formatPropertyKey(field.name)}${field.optional ? '?' : ''}: ${field.type.text}`
  })
  return {
    text: `{ ${parts.join('; ')} }`,
    refs: [...refs].sort((left, right) => left.localeCompare(right)),
  }
}

function assertNoBinary(
  schema: JsonSchema,
  fieldName: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): void {
  if (schema.$ref !== undefined) {
    withSchemaRef(schema.$ref, schemas, stack, (target) => {
      assertNoBinary(target, fieldName, schemas, stack)
    })
    return
  }

  if (schema.format === 'binary') {
    const types = nonNullTypes(schema)
    if (types.length === 0 || types.every((type) => type === 'string')) {
      throw fieldError(fieldName, 'nested binary values are not supported')
    }
  }

  for (const group of [schema.allOf, schema.oneOf, schema.anyOf]) {
    for (const member of group ?? []) {
      assertNoBinary(member, fieldName, schemas, stack)
    }
  }
  for (const property of Object.values(schema.properties ?? {})) {
    assertNoBinary(property, fieldName, schemas, stack)
  }
  if (schema.items !== undefined) {
    const items = Array.isArray(schema.items) ? schema.items : [schema.items]
    for (const item of items) {
      assertNoBinary(item, fieldName, schemas, stack)
    }
  }
  if (isSchema(schema.additionalProperties)) {
    assertNoBinary(schema.additionalProperties, fieldName, schemas, stack)
  }
}

function isNullableSchema(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): boolean {
  if (schema.nullable === true || schemaTypes(schema).includes('null')) {
    return true
  }
  if (schema.$ref !== undefined) {
    return withSchemaRef(schema.$ref, schemas, stack, (target) =>
      isNullableSchema(target, schemas, stack),
    )
  }
  if ((schema.allOf ?? []).some((member) => isNullableSchema(member, schemas, stack))) {
    return true
  }
  const union = schema.oneOf ?? schema.anyOf
  if (union !== undefined && union.length > 0) {
    return union.some((member) => isNullableSchema(member, schemas, stack))
  }
  return false
}

function unwrapArraySchema(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): JsonSchema {
  if (schema.$ref !== undefined) {
    return withSchemaRef(schema.$ref, schemas, stack, (target) =>
      unwrapArraySchema(target, schemas, stack),
    )
  }
  const structural = (schema.allOf ?? []).filter((member) => !isIgnorableMultipartMember(member))
  if (
    structural.length === 1 &&
    schema.items === undefined &&
    !schemaTypes(schema).includes('array')
  ) {
    return unwrapArraySchema(structural[0]!, schemas, stack)
  }
  return schema
}

function schemaIsString(
  schema: JsonSchema,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
): boolean {
  if (schema.$ref !== undefined) {
    return withSchemaRef(schema.$ref, schemas, stack, (target) =>
      schemaIsString(target, schemas, stack),
    )
  }
  if (schema.enum !== undefined) {
    return schema.enum.every((value) => value === null || typeof value === 'string')
  }
  if (schema.const !== undefined) {
    return typeof schema.const === 'string'
  }
  const structural = (schema.allOf ?? []).filter((member) => !isIgnorableMultipartMember(member))
  if (structural.length > 0) {
    return structural.every((member) => schemaIsString(member, schemas, stack))
  }
  const union = schema.oneOf ?? schema.anyOf
  if (union !== undefined && union.length > 0) {
    return union.every((member) => schemaIsString(member, schemas, stack))
  }
  const types = nonNullTypes(schema)
  return types.length > 0 && types.every((type) => type === 'string')
}

function hasBinaryFormat(schema: JsonSchema, seen: Set<JsonSchema> = new Set()): boolean {
  if (seen.has(schema)) {
    return false
  }
  seen.add(schema)
  if (schema.format === 'binary') {
    return true
  }
  return (schema.allOf ?? []).some((member) => hasBinaryFormat(member, seen))
}

function isBinarySchema(schema: JsonSchema): boolean {
  if (schema.format !== 'binary') {
    return false
  }
  const types = nonNullTypes(schema)
  return types.length === 0 || types.every((type) => type === 'string')
}

function isPrimitiveType(type: string): boolean {
  return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean'
}

function isIgnorableMultipartMember(schema: JsonSchema): boolean {
  const rest: JsonSchema = { ...schema }
  delete rest.nullable
  return isMetadataOnlySchema(rest)
}

function readEncodingMap(encoding: OpenApiMediaType['encoding']): Record<string, OpenApiEncoding> {
  if (encoding === undefined) {
    return {}
  }
  if (encoding === null || typeof encoding !== 'object' || Array.isArray(encoding)) {
    throw multipartError('encoding must be an object')
  }
  return encoding
}

function withSchemaRef<T>(
  ref: string,
  schemas: Record<string, JsonSchema> | undefined,
  stack: Set<string>,
  visit: (target: JsonSchema) => T,
): T {
  const name = resolveRefName(ref)
  if (stack.has(name)) {
    throw new Error(`Cyclic $ref: ${ref}`)
  }
  const target = schemas?.[name]
  if (target === undefined) {
    throw new Error(`Unresolved $ref: ${ref}`)
  }
  stack.add(name)
  try {
    return visit(target)
  } finally {
    stack.delete(name)
  }
}

function compactTypeText(text: string): string {
  const leaf = /\{\n((?:[ \t]+[^{}\n]*\n)+)[ \t]*\}/g
  let current = text
  let previous = ''
  while (current !== previous) {
    previous = current
    if (leaf.test(current)) {
      leaf.lastIndex = 0
      current = current.replace(leaf, (_match, inner: string) => joinObjectLines(inner))
    }
  }

  const nested = /\{\n((?:[ \t]+[^\n]*\n)+)[ \t]*\}/g
  previous = ''
  while (current !== previous) {
    previous = current
    if (nested.test(current)) {
      nested.lastIndex = 0
      current = current.replace(nested, (_match, inner: string) => joinObjectLines(inner))
    }
  }
  return current.trim()
}

function joinObjectLines(inner: string): string {
  const lines = inner
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
  return `{ ${lines.join('; ')} }`
}

function isSchema(value: JsonSchema | boolean | undefined): value is JsonSchema {
  return value !== undefined && value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonNullTypes(schema: JsonSchema): string[] {
  return schemaTypes(schema).filter((type) => type !== 'null')
}

function schemaTypes(schema: JsonSchema): string[] {
  if (schema.type === undefined) {
    return []
  }
  return Array.isArray(schema.type) ? schema.type : [schema.type]
}

function multipartError(detail: string): Error {
  return new Error(`Unsupported multipart/form-data body: ${detail}`)
}

function fieldError(name: string, detail: string): Error {
  return new Error(`Unsupported multipart/form-data field "${name}": ${detail}`)
}
