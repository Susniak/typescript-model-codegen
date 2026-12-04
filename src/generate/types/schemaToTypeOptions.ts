import type { EnumRegistry } from '@/models/EnumRegistry.js'

export type SchemaToTypeOptions = {
  enumRegistry?: EnumRegistry
  /**
   * When rendering the file that defines this enum type, expand literals instead
   * of importing itself.
   */
  selfName?: string
}
