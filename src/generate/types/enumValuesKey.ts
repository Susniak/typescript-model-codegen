/** Stable key for deduplicating enum value sets. */
export function enumValuesKey(values: unknown[]): string {
  return JSON.stringify(values)
}
