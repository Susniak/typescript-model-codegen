/**
 * When a schema type shares the domain class name (`Health` service + `Health` type),
 * alias the imported type to `${name}Type`.
 */
export function aliasConflictingTypeName(domain: string, typeName: string): string {
  return typeName === domain ? `${typeName}Type` : typeName
}

/**
 * Rewrites type text so conflicting schema names use the `${name}Type` alias.
 * String literals stay as written: an enum value `"Health"` is not `HealthType`.
 */
export function rewriteConflictingTypeText(domain: string, text: string, refs: string[]): string {
  if (!refs.includes(domain)) {
    return text
  }
  return replaceIdentifierOutsideStrings(text, domain, `${domain}Type`)
}

function replaceIdentifierOutsideStrings(text: string, name: string, replacement: string): string {
  const pattern = new RegExp(`\\b${escapeRegExp(name)}\\b`, 'g')
  let result = ''
  let cursor = 0

  while (cursor < text.length) {
    const quoteAt = nextQuote(text, cursor)
    result += text.slice(cursor, quoteAt).replace(pattern, replacement)
    if (quoteAt >= text.length) {
      break
    }
    const end = endOfString(text, quoteAt)
    result += text.slice(quoteAt, end)
    cursor = end
  }

  return result
}

function nextQuote(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"' || char === "'" || char === '`') {
      return index
    }
  }
  return text.length
}

function endOfString(text: string, start: number): number {
  const quote = text[start]
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index]
    if (char === '\\') {
      index += 1
      continue
    }
    if (char === quote) {
      return index + 1
    }
  }
  return text.length
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
