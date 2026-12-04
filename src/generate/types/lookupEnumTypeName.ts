import { enumValuesKey } from '@/generate/types/enumValuesKey.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'

/** Returns the shared type name for an enum value set, if registered. */
export function lookupEnumTypeName(
  registry: EnumRegistry | undefined,
  values: unknown[],
): string | undefined {
  if (registry === undefined) {
    return undefined
  }
  return registry.nameByValuesKey.get(enumValuesKey(values))
}
