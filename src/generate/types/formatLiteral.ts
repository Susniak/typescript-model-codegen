/** Formats a JSON Schema enum/const value as a TypeScript literal. */
export function formatLiteral(value: unknown): string {
  if (value === null) {
    return 'null'
  }

  if (typeof value === 'string') {
    return JSON.stringify(value)
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }

  throw new Error(`Unsupported enum/const value: ${JSON.stringify(value)}`)
}
