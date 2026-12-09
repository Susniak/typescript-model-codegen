const MEDIA_TYPE = /^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+$/

/** Media type without parameters. `text/plain; charset=utf-8` becomes `text/plain`. */
export function parseMediaType(value: string, subject: 'request body' | 'response'): string {
  const base = value.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!MEDIA_TYPE.test(base)) {
    throw new Error(`Unsupported ${subject} content type: ${value.trim()}`)
  }
  return base
}

export function isJsonMediaType(contentType: string): boolean {
  return contentType === 'application/json' || contentType.endsWith('+json')
}

/**
 * Picks the JSON entry the client sends or decodes.
 * An entry that has a schema wins over one that does not.
 * `application/json` wins over another `+json` type.
 */
export function pickJsonEntry<T extends { contentType: string; media: { schema?: unknown } }>(
  entries: T[],
): T | undefined {
  const json = entries.filter((entry) => isJsonMediaType(entry.contentType))
  const withSchema = json.filter((entry) => entry.media.schema !== undefined)
  const pool = withSchema.length > 0 ? withSchema : json
  return pool.find((entry) => entry.contentType === 'application/json') ?? pool[0]
}
