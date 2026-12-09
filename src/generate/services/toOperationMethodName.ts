import { toPascalCase } from '@/generate/services/toPascalCase.js'
import type { HttpMethod } from '@/models/ServiceOperation.js'

/**
 * Names already used by `BaseService` or the generated subclass.
 * An `operationId` of `constructor` becomes the class constructor, and
 * `rebindFetch` replaces the hook `ApiClient.setConfig` calls.
 */
const SERVICE_MEMBER_NAMES = new Set([
  'constructor',
  'rebindFetch',
  'fetch',
  'config',
  'createFetch',
])

/**
 * Prefers OpenAPI `operationId`; otherwise builds camelCase from HTTP method + path
 * (`GET /pets` → `getPets`, `{id}` → `ById`).
 * An `operationId` that is not an identifier, or that would override a service member,
 * falls through to the path name.
 */
export function toOperationMethodName(
  method: HttpMethod,
  path: string,
  operationId: string | undefined,
): string {
  if (
    operationId !== undefined &&
    isValidIdentifier(operationId) &&
    !SERVICE_MEMBER_NAMES.has(operationId)
  ) {
    return operationId
  }

  const segments = path
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      if (segment.startsWith('{') && segment.endsWith('}')) {
        return `By${toPascalCase(segment.slice(1, -1))}`
      }
      return toPascalCase(segment)
    })

  return `${method}${segments.join('')}`
}

function isValidIdentifier(value: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value)
}
