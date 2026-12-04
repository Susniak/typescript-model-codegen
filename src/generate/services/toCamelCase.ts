/** Converts PascalCase (`AgentPrompts`) to camelCase (`agentPrompts`). */
export function toCamelCase(value: string): string {
  if (value.length === 0) {
    return value
  }
  return value.charAt(0).toLowerCase() + value.slice(1)
}
