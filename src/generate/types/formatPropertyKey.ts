/** Formats an object property key, quoting when it is not a valid identifier. */
export function formatPropertyKey(key: string): string {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return key
  }
  return JSON.stringify(key)
}
