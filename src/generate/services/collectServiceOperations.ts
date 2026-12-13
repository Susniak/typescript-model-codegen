import { collectOperationParams } from '@/generate/services/collectOperationParams.js'
import { resolveOperationDomain } from '@/generate/services/resolveOperationDomain.js'
import { resolveOperationResponseType } from '@/generate/services/resolveOperationResponseType.js'
import { selectRequestBody } from '@/generate/services/selectRequestBody.js'
import { toOperationMethodName } from '@/generate/services/toOperationMethodName.js'
import { buildEnumRegistry } from '@/generate/types/buildEnumRegistry.js'
import { isOpenApiReference } from '@/parse/isOpenApiReference.js'
import { resolveOpenApiDocument } from '@/parse/resolveOpenApiDocument.js'
import type { OpenApiDocument } from '@/models/OpenApiDocument.js'
import type { HttpMethod, ServiceOperation } from '@/models/ServiceOperation.js'

const HTTP_METHODS: HttpMethod[] = ['get', 'put', 'post', 'delete', 'patch']

/**
 * Walks OpenAPI paths into flat service operations with domain, method names, and types.
 */
export function collectServiceOperations(document: OpenApiDocument): ServiceOperation[] {
  const resolved = resolveOpenApiDocument(document)
  const operations: ServiceOperation[] = []
  const usedNamesByDomain = new Map<string, Set<string>>()
  const enumRegistry = buildEnumRegistry(resolved)

  for (const [path, pathItem] of Object.entries(resolved.paths ?? {})) {
    if (pathItem === undefined) {
      continue
    }

    for (const method of HTTP_METHODS) {
      const operation = pathItem[method]
      if (operation === undefined) {
        continue
      }

      const domain = resolveOperationDomain(path, operation.tags)
      const baseName = toOperationMethodName(method, path, operation.operationId)
      const methodName = uniquifyMethodName(domain, baseName, usedNamesByDomain)
      const { pathParams, queryParams } = collectOperationParams(
        operation.parameters,
        enumRegistry,
        resolved.components?.schemas,
      )
      assertDeclaredPathParams(path, pathParams)

      const requestBody = operation.requestBody
      if (requestBody !== undefined && isOpenApiReference(requestBody)) {
        throw new Error(`Unresolved $ref: ${requestBody.$ref}`)
      }

      const body = selectRequestBody(
        requestBody?.content,
        enumRegistry,
        resolved.components?.schemas,
      )
      const response = resolveOperationResponseType(operation.responses, enumRegistry)

      operations.push({
        method,
        path,
        domain,
        methodName,
        summary: operation.summary,
        pathParams,
        queryParams,
        body,
        response: { text: response.text, refs: response.refs },
        responseEncodings: response.encodings,
      })
    }
  }

  return operations
}

function assertDeclaredPathParams(path: string, pathParams: { name: string }[]): void {
  const declared = new Set(pathParams.map((param) => param.name))
  for (const match of path.matchAll(/\{([^}]+)\}/g)) {
    const name = match[1]
    if (name === undefined || declared.has(name)) {
      continue
    }
    throw new Error(`Path parameter "${name}" in "${path}" is not declared`)
  }
}

function uniquifyMethodName(
  domain: string,
  baseName: string,
  usedNamesByDomain: Map<string, Set<string>>,
): string {
  let names = usedNamesByDomain.get(domain)
  if (names === undefined) {
    names = new Set()
    usedNamesByDomain.set(domain, names)
  }

  if (!names.has(baseName)) {
    names.add(baseName)
    return baseName
  }

  let suffix = 2
  while (names.has(`${baseName}${suffix}`)) {
    suffix += 1
  }

  const unique = `${baseName}${suffix}`
  names.add(unique)
  return unique
}
