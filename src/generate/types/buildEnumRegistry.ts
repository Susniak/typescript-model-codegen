import { enumValuesKey } from '@/generate/types/enumValuesKey.js'
import { toPascalCase } from '@/generate/services/toPascalCase.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import { resolveOpenApiDocument } from '@/parse/resolveOpenApiDocument.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { OpenApiDocument } from '@/models/OpenApiDocument.js'

/**
 * Collects enums from `components.schemas` (top-level + nested fields) and path/query
 * parameters, including parameters inherited from the path item. Identical value sets
 * share one type name.
 */
export function buildEnumRegistry(document: OpenApiDocument): EnumRegistry {
  const resolved = resolveOpenApiDocument(document)
  const schemas = resolved.components?.schemas ?? {}
  const registry: EnumRegistry = {
    nameByValuesKey: new Map(),
    definitions: new Map(),
  }

  // Names already used by non-enum schemas must not be stolen by extracted enums.
  const reservedNames = new Set(
    Object.entries(schemas)
      .filter(([, schema]) => extractEnumValues(schema) === undefined)
      .map(([name]) => name),
  )

  // Prefer official top-level enum schema names.
  for (const [name, schema] of Object.entries(schemas)) {
    const values = extractEnumValues(schema)
    if (values !== undefined) {
      registerEnum(registry, reservedNames, values, name)
    }
  }

  // Nested field enums — reuse existing names when values match.
  // Sort schema names so shorter/base names win naming (AgentPrompt before AgentPromptSummary).
  for (const schemaName of Object.keys(schemas).sort((a, b) => a.localeCompare(b))) {
    const schema = schemas[schemaName]!
    walkNestedSchemaEnums(schema, (values, propertyPath) => {
      const suggested = `${schemaName}${propertyPath.map((part) => toPascalCase(part)).join('')}`
      registerEnum(registry, reservedNames, values, suggested)
    })
  }

  // Operation parameters (path/query) — often repeat schema field enums.
  for (const pathItem of Object.values(resolved.paths ?? {})) {
    if (pathItem === undefined) {
      continue
    }
    for (const method of ['get', 'put', 'post', 'delete', 'patch'] as const) {
      const operation = pathItem[method]
      if (operation?.parameters === undefined) {
        continue
      }
      for (const parameter of operation.parameters) {
        if (isOpenApiReference(parameter)) {
          throw new Error(`Unresolved $ref: ${parameter.$ref}`)
        }
        if (parameter.in !== 'path' && parameter.in !== 'query') {
          continue
        }
        const values = extractEnumValues(parameter.schema)
        if (values === undefined) {
          continue
        }
        registerEnum(registry, reservedNames, values, `Param${toPascalCase(parameter.name)}`)
      }
    }
  }

  return registry
}

function registerEnum(
  registry: EnumRegistry,
  reservedNames: Set<string>,
  values: unknown[],
  suggestedName: string,
): void {
  const key = enumValuesKey(values)
  if (registry.nameByValuesKey.has(key)) {
    return
  }

  const name = allocateName(suggestedName, reservedNames, registry.definitions)
  reservedNames.add(name)
  registry.nameByValuesKey.set(key, name)
  registry.definitions.set(name, { name, values })
}

function allocateName(
  desired: string,
  reservedNames: Set<string>,
  definitions: Map<string, unknown>,
): string {
  if (!reservedNames.has(desired) && !definitions.has(desired)) {
    return desired
  }

  let suffix = 2
  while (reservedNames.has(`${desired}${suffix}`) || definitions.has(`${desired}${suffix}`)) {
    suffix += 1
  }
  return `${desired}${suffix}`
}

function extractEnumValues(schema: JsonSchema | undefined): unknown[] | undefined {
  if (schema === undefined) {
    return undefined
  }
  if (schema.enum !== undefined && schema.enum.length > 0) {
    return schema.enum
  }
  if (schema.const !== undefined) {
    return [schema.const]
  }
  return undefined
}

function walkNestedSchemaEnums(
  schema: JsonSchema,
  onEnum: (values: unknown[], propertyPath: string[]) => void,
  propertyPath: string[] = [],
): void {
  if (schema.$ref !== undefined) {
    return
  }

  if (propertyPath.length > 0) {
    const values = extractEnumValues(schema)
    if (values !== undefined) {
      onEnum(values, propertyPath)
      return
    }
  }

  if (schema.properties !== undefined) {
    for (const [propertyName, propertySchema] of Object.entries(schema.properties)) {
      walkNestedSchemaEnums(propertySchema, onEnum, [...propertyPath, propertyName])
    }
  }

  if (schema.items !== undefined) {
    if (Array.isArray(schema.items)) {
      for (const [index, item] of schema.items.entries()) {
        walkNestedSchemaEnums(item, onEnum, [...propertyPath, String(index)])
      }
    } else {
      walkNestedSchemaEnums(schema.items, onEnum, [...propertyPath, 'Item'])
    }
  }

  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties === 'object'
  ) {
    walkNestedSchemaEnums(schema.additionalProperties, onEnum, [...propertyPath, 'Value'])
  }

  for (const key of ['oneOf', 'anyOf', 'allOf'] as const) {
    const members = schema[key]
    if (members === undefined) {
      continue
    }
    for (const [index, member] of members.entries()) {
      walkNestedSchemaEnums(member, onEnum, [...propertyPath, `${key}${index}`])
    }
  }
}
