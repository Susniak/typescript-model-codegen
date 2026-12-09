import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import type {
  OpenApiDocument,
  OpenApiOperation,
  OpenApiParameter,
  OpenApiParameterOrRef,
  OpenApiPathItem,
  OpenApiRequestBody,
  OpenApiRequestBodyOrRef,
  OpenApiResponse,
  OpenApiResponseOrRef,
} from '@/models/OpenApiDocument.js'

const PARAMETERS_PREFIX = '#/components/parameters/'
const REQUEST_BODIES_PREFIX = '#/components/requestBodies/'
const RESPONSES_PREFIX = '#/components/responses/'

const OPERATION_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'patch',
  'options',
  'head',
  'trace',
] as const satisfies readonly (keyof OpenApiPathItem)[]

/**
 * Inlines `#/components/parameters`, `requestBodies`, and `responses` references
 * and copies path-item parameters onto each operation. An operation parameter
 * with the same `name` and `in` replaces the path-item parameter.
 * Schema `$ref`s stay in place for type generation.
 */
export function resolveOpenApiDocument(document: OpenApiDocument): OpenApiDocument {
  if (document.paths === undefined) {
    return document
  }

  const paths: Record<string, OpenApiPathItem> = {}
  for (const [path, pathItem] of Object.entries(document.paths)) {
    if (pathItem === undefined || pathItem === null) {
      continue
    }
    if (typeof pathItem !== 'object' || Array.isArray(pathItem)) {
      throw new Error(`OpenAPI path item "${path}" must be an object`)
    }
    if (isOpenApiReference(pathItem)) {
      throw new Error(`Unsupported $ref: ${pathItem.$ref}`)
    }
    paths[path] = resolvePathItem(document, pathItem)
  }

  return {
    ...document,
    paths,
  }
}

function resolvePathItem(document: OpenApiDocument, pathItem: OpenApiPathItem): OpenApiPathItem {
  const { parameters, ...rest } = pathItem
  const resolved: OpenApiPathItem = { ...rest }

  for (const method of OPERATION_METHODS) {
    const operation = pathItem[method]
    if (operation === undefined) {
      continue
    }
    resolved[method] = resolveOperation(document, operation, parameters)
  }

  return resolved
}

function resolveOperation(
  document: OpenApiDocument,
  operation: OpenApiOperation,
  pathParameters: OpenApiParameterOrRef[] | undefined,
): OpenApiOperation {
  return {
    ...operation,
    parameters: mergeParameters(document, pathParameters, operation.parameters),
    requestBody: resolveRequestBody(document, operation.requestBody, []),
    responses: resolveResponses(document, operation.responses),
  }
}

/**
 * Path-item parameters come first. An operation entry with the same `name` and `in`
 * replaces that slot; other operation parameters are appended.
 */
function mergeParameters(
  document: OpenApiDocument,
  pathParameters: OpenApiParameterOrRef[] | undefined,
  operationParameters: OpenApiParameterOrRef[] | undefined,
): OpenApiParameter[] | undefined {
  const merged: OpenApiParameter[] = []

  for (const parameter of parameterList(pathParameters)) {
    merged.push(resolveParameter(document, parameter, []))
  }

  for (const parameter of parameterList(operationParameters)) {
    const resolvedParameter = resolveParameter(document, parameter, [])
    const index = merged.findIndex(
      (existing) =>
        existing.name === resolvedParameter.name && existing.in === resolvedParameter.in,
    )
    if (index >= 0) {
      merged[index] = resolvedParameter
    } else {
      merged.push(resolvedParameter)
    }
  }

  return merged.length > 0 ? merged : undefined
}

function parameterList(parameters: OpenApiParameterOrRef[] | undefined): OpenApiParameterOrRef[] {
  if (parameters === undefined) {
    return []
  }
  if (!Array.isArray(parameters)) {
    throw new Error('OpenAPI parameters must be an array')
  }
  return parameters
}

function resolveParameter(
  document: OpenApiDocument,
  parameter: OpenApiParameterOrRef,
  stack: string[],
): OpenApiParameter {
  if (parameter === null || typeof parameter !== 'object' || Array.isArray(parameter)) {
    throw new Error('OpenAPI parameter must be an object')
  }

  if (isOpenApiReference(parameter)) {
    if (stack.includes(parameter.$ref)) {
      throw new Error(`Cyclic $ref: ${parameter.$ref}`)
    }
    const name = readComponentName(parameter.$ref, PARAMETERS_PREFIX)
    const target = lookupComponent(document.components?.parameters, name, parameter.$ref)
    return resolveParameter(document, target, [...stack, parameter.$ref])
  }

  if (!isNonEmptyString(parameter.name) || !isNonEmptyString(parameter.in)) {
    const via = stack[stack.length - 1]
    throw new Error(
      via !== undefined
        ? `Unresolved $ref: ${via}`
        : 'OpenAPI parameter is missing string "name" or "in"',
    )
  }

  return {
    name: parameter.name,
    in: parameter.in,
    ...(typeof parameter.required === 'boolean' ? { required: parameter.required } : {}),
    ...(typeof parameter.style === 'string' ? { style: parameter.style } : {}),
    ...(typeof parameter.explode === 'boolean' ? { explode: parameter.explode } : {}),
    ...(parameter.schema !== undefined ? { schema: parameter.schema } : {}),
  }
}

function resolveRequestBody(
  document: OpenApiDocument,
  body: OpenApiRequestBodyOrRef | undefined,
  stack: string[],
): OpenApiRequestBody | undefined {
  if (body === undefined) {
    return undefined
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('OpenAPI requestBody must be an object')
  }
  if (!isOpenApiReference(body)) {
    return copyRequestBody(body)
  }
  if (stack.includes(body.$ref)) {
    throw new Error(`Cyclic $ref: ${body.$ref}`)
  }

  const name = readComponentName(body.$ref, REQUEST_BODIES_PREFIX)
  const target = lookupComponent(document.components?.requestBodies, name, body.$ref)
  return resolveRequestBody(document, target, [...stack, body.$ref])
}

function copyRequestBody(body: OpenApiRequestBody): OpenApiRequestBody {
  return {
    ...(typeof body.required === 'boolean' ? { required: body.required } : {}),
    ...(body.content !== undefined ? { content: body.content } : {}),
  }
}

function resolveResponses(
  document: OpenApiDocument,
  responses: Record<string, OpenApiResponseOrRef> | undefined,
): Record<string, OpenApiResponse> | undefined {
  if (responses === undefined) {
    return undefined
  }

  const resolved: Record<string, OpenApiResponse> = {}
  for (const [status, response] of Object.entries(responses)) {
    resolved[status] = resolveResponse(document, response, [])
  }
  return resolved
}

function resolveResponse(
  document: OpenApiDocument,
  response: OpenApiResponseOrRef,
  stack: string[],
): OpenApiResponse {
  if (response === null || typeof response !== 'object' || Array.isArray(response)) {
    throw new Error('OpenAPI response must be an object')
  }
  if (!isOpenApiReference(response)) {
    return copyResponse(response)
  }
  if (stack.includes(response.$ref)) {
    throw new Error(`Cyclic $ref: ${response.$ref}`)
  }

  const name = readComponentName(response.$ref, RESPONSES_PREFIX)
  const target = lookupComponent(document.components?.responses, name, response.$ref)
  return resolveResponse(document, target, [...stack, response.$ref])
}

function copyResponse(response: OpenApiResponse): OpenApiResponse {
  return {
    ...(response.description !== undefined ? { description: response.description } : {}),
    ...(response.content !== undefined ? { content: response.content } : {}),
  }
}

function lookupComponent<T>(map: Record<string, T> | undefined, name: string, ref: string): T {
  if (map === undefined || !Object.hasOwn(map, name)) {
    throw new Error(`Unresolved $ref: ${ref}`)
  }
  return map[name]
}

function readComponentName(ref: string, prefix: string): string {
  if (!ref.startsWith(prefix)) {
    throw new Error(`Unsupported $ref: ${ref}`)
  }

  const token = ref.slice(prefix.length)
  if (token.length === 0 || token.includes('/')) {
    throw new Error(`Unsupported $ref: ${ref}`)
  }

  return decodePointerToken(ref, token)
}

/** Percent-decodes a JSON Pointer token, then unescapes `~1` and `~0`. */
function decodePointerToken(ref: string, token: string): string {
  let decoded: string
  try {
    decoded = decodeURIComponent(token)
  } catch {
    throw new Error(`Unsupported $ref: ${ref}`)
  }
  return decoded.replace(/~1/g, '/').replace(/~0/g, '~')
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}
