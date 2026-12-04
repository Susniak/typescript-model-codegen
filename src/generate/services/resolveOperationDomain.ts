import { toPascalCase } from '@/generate/services/toPascalCase.js'

/**
 * Domain = first OpenAPI tag, else first path segment, else `Default`.
 */
export function resolveOperationDomain(path: string, tags: string[] | undefined): string {
  const tag = tags?.[0]?.trim()
  if (tag !== undefined && tag.length > 0) {
    return toPascalCase(tag)
  }

  const firstSegment = path.split('/').find((segment) => segment.length > 0)
  if (firstSegment !== undefined) {
    const withoutParam =
      firstSegment.startsWith('{') && firstSegment.endsWith('}')
        ? firstSegment.slice(1, -1)
        : firstSegment
    const domain = toPascalCase(withoutParam)
    if (domain.length > 0) {
      return domain
    }
  }

  return 'Default'
}
