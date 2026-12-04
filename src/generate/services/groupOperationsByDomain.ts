import type { ServiceOperation } from '@/models/ServiceOperation.js'

/**
 * Groups operations by domain name; domains are sorted alphabetically,
 * operations within a domain by method name.
 */
export function groupOperationsByDomain(
  operations: ServiceOperation[],
): Map<string, ServiceOperation[]> {
  const grouped = new Map<string, ServiceOperation[]>()

  for (const operation of operations) {
    const existing = grouped.get(operation.domain)
    if (existing === undefined) {
      grouped.set(operation.domain, [operation])
    } else {
      existing.push(operation)
    }
  }

  for (const domainOperations of grouped.values()) {
    domainOperations.sort((a, b) => a.methodName.localeCompare(b.methodName))
  }

  return new Map([...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)))
}
