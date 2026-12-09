import { resolveQueryArrayFormat } from '@/generate/services/resolveQueryArrayFormat.js'
import { assertBindingName } from '@/generate/typescriptName.js'
import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import { isEffectivelyUnknownSchema } from '@/generate/types/isEffectivelyUnknownSchema.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'
import type { OpenApiParameterOrRef } from '@/models/OpenApiDocument.js'
import type { OperationParam, TypeReference } from '@/models/ServiceOperation.js'

/** A query field with no schema. `unknown` is not assignable to the request's query record. */
const UNSPECIFIED_QUERY_TYPE: TypeReference = {
  text: 'string | number | boolean | null',
  refs: [],
}

export type CollectedParams = {
  pathParams: OperationParam[]
  queryParams: OperationParam[]
}

/**
 * Splits OpenAPI parameters into path + query args with TypeScript types.
 * Array query parameters use repeated keys, unless `explode` is false.
 */
export function collectOperationParams(
  parameters: OpenApiParameterOrRef[] | undefined,
  enumRegistry?: EnumRegistry,
  schemas?: Record<string, JsonSchema>,
): CollectedParams {
  const pathParams: OperationParam[] = []
  const queryParams: OperationParam[] = []

  for (const parameter of parameters ?? []) {
    if (isOpenApiReference(parameter)) {
      throw new Error(`Unresolved $ref: ${parameter.$ref}`)
    }

    if (parameter.in !== 'path' && parameter.in !== 'query') {
      continue
    }

    const queryArray =
      parameter.in === 'query' ? resolveQueryArrayFormat(parameter, schemas) : undefined

    const param: OperationParam = {
      name: parameter.name,
      required: parameter.in === 'path' ? true : parameter.required === true,
      type:
        parameter.in === 'query'
          ? queryParamType(parameter.schema, enumRegistry)
          : resolveTypeReference(parameter.schema, enumRegistry),
      ...(queryArray === 'csv' ? { commaSeparated: true } : {}),
    }

    if (parameter.in === 'path') {
      assertBindingName(parameter.name, 'Path parameter')
      pathParams.push(param)
    } else {
      queryParams.push(param)
    }
  }

  return { pathParams, queryParams }
}

function queryParamType(
  schema: JsonSchema | undefined,
  enumRegistry: EnumRegistry | undefined,
): TypeReference {
  if (schema === undefined || isEffectivelyUnknownSchema(schema)) {
    return UNSPECIFIED_QUERY_TYPE
  }
  return resolveTypeReference(schema, enumRegistry)
}
