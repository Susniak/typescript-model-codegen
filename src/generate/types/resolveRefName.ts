const COMPONENTS_SCHEMA_PREFIX = '#/components/schemas/'

/**
 * Resolves `#/components/schemas/Foo` → `Foo`. Throws on unsupported refs.
 */
export function resolveRefName(ref: string): string {
  if (!ref.startsWith(COMPONENTS_SCHEMA_PREFIX)) {
    throw new Error(`Unsupported schema $ref: ${ref}`)
  }

  const name = ref.slice(COMPONENTS_SCHEMA_PREFIX.length)
  if (name.length === 0 || name.includes('/')) {
    throw new Error(`Unsupported schema $ref: ${ref}`)
  }

  return name
}
