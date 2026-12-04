/**
 * When a schema type shares the domain class name (`Health` service + `Health` type),
 * alias the imported type to `${name}Type`.
 */
export function aliasConflictingTypeName(domain: string, typeName: string): string {
  return typeName === domain ? `${typeName}Type` : typeName
}

/** Rewrites type text so conflicting schema names use the `${name}Type` alias. */
export function rewriteConflictingTypeText(domain: string, text: string, refs: string[]): string {
  let result = text
  for (const ref of refs) {
    if (ref !== domain) {
      continue
    }
    result = result.replace(new RegExp(`\\b${escapeRegExp(ref)}\\b`, 'g'), `${ref}Type`)
  }
  return result
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
