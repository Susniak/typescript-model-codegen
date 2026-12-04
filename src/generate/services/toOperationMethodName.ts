import { toPascalCase } from '@/generate/services/toPascalCase.js'
import type { HttpMethod } from '@/models/ServiceOperation.js'

/**
 * Prefers OpenAPI `operationId`; otherwise builds camelCase from HTTP method + path
 * (`GET /pets` → `getPets`, `{id}` → `ById`).
 */
export function toOperationMethodName(
  method: HttpMethod,
  path: string,
  operationId: string | undefined,
): string {
  if (operationId !== undefined && isValidIdentifier(operationId)) {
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
