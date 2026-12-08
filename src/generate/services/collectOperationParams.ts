import { resolveTypeReference } from '@/generate/services/resolveTypeReference.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { OpenApiParameterOrRef } from '@/models/OpenApiDocument.js'
import type { OperationParam } from '@/models/ServiceOperation.js'

export type CollectedParams = {
  pathParams: OperationParam[]
  queryParams: OperationParam[]
}

/**
 * Splits OpenAPI parameters into path + query args with TypeScript types.
 */
export function collectOperationParams(
  parameters: OpenApiParameterOrRef[] | undefined,
  enumRegistry?: EnumRegistry,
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

    const param: OperationParam = {
      name: parameter.name,
      required: parameter.in === 'path' ? true : parameter.required === true,
      type: resolveTypeReference(parameter.schema, enumRegistry),
    }

    if (parameter.in === 'path') {
      pathParams.push(param)
    } else {
      queryParams.push(param)
    }
  }

  return { pathParams, queryParams }
}
