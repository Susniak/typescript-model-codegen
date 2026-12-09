import type { ServiceOperation } from '@/models/ServiceOperation.js'

/** Collects unique schema type names referenced by a domain's operations. */
export function collectOperationTypeRefs(operations: ServiceOperation[]): string[] {
  const refs = new Set<string>()

  for (const operation of operations) {
    for (const param of operation.pathParams) {
      for (const ref of param.type.refs) {
        refs.add(ref)
      }
    }
    for (const param of operation.queryParams) {
      for (const ref of param.type.refs) {
        refs.add(ref)
      }
    }
    if (operation.body !== undefined) {
      for (const ref of operation.body.type.refs) {
        refs.add(ref)
      }
    }
    for (const ref of operation.response.refs) {
      refs.add(ref)
    }
  }

  return [...refs].sort((a, b) => a.localeCompare(b))
}
