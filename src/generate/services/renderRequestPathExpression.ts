/**
 * Turns an OpenAPI path template into a TypeScript template-literal expression
 * with path params encoded (`/words/{id}` → `` `/words/${encodeURIComponent(String(id))}` ``).
 */
export function renderRequestPathExpression(path: string): string {
  const escaped = path.replace(/\\/g, '\\\\').replace(/`/g, '\\`')
  const withParams = escaped.replace(/\{([^}]+)\}/g, (_, name: string) => {
    return `\${encodeURIComponent(String(${name}))}`
  })
  return `\`${withParams}\``
}
