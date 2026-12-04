export type EnumDefinition = {
  /** Generated / schema type name (e.g. `TaskStatus`, `HealthStatus`). */
  name: string
  values: unknown[]
}

/**
 * Deduplicated enum types discovered from OpenAPI schemas and parameters.
 * Same value set always maps to one type name.
 */
export type EnumRegistry = {
  /** JSON-stable enum values key → type name */
  nameByValuesKey: Map<string, string>
  /** type name → definition (unique by name) */
  definitions: Map<string, EnumDefinition>
}
