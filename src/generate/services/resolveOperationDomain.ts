import { toPascalCase } from '@/generate/services/toPascalCase.js'
import { assertServiceName } from '@/generate/typescriptName.js'

/**
 * Domain = first OpenAPI tag, else first path segment, else `Default`.
 * A tag that does not become a class name stops generation. A path segment
 * that disappears (`---`) still falls through to the next rule.
 */
export function resolveOperationDomain(path: string, tags: string[] | undefined): string {
  const tag = tags?.[0]?.trim()
  if (tag !== undefined && tag.length > 0) {
    const domain = toPascalCase(tag)
    assertServiceName(domain, `tag "${tag}"`)
    return domain
  }

  const firstSegment = path.split('/').find((segment) => segment.length > 0)
  if (firstSegment !== undefined) {
    const withoutParam =
      firstSegment.startsWith('{') && firstSegment.endsWith('}')
        ? firstSegment.slice(1, -1)
        : firstSegment
    const domain = toPascalCase(withoutParam)
    if (domain.length > 0) {
      assertServiceName(domain, `path "${path}"`)
      return domain
    }
  }

  return 'Default'
}
