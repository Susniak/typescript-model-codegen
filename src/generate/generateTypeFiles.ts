import { assertTypeName } from '@/generate/typescriptName.js'
import { buildEnumRegistry } from '@/generate/types/buildEnumRegistry.js'
import { renderEnumTypeFile } from '@/generate/types/renderEnumTypeFile.js'
import { renderTypeFile } from '@/generate/types/renderTypeFile.js'
import { renderTypesIndexFile } from '@/generate/types/renderTypesIndexFile.js'
import type { GeneratedFile } from '@/models/GeneratedFile.js'
import type { OpenApiDocument } from '@/models/OpenApiDocument.js'

/**
 * Emits schema types, extracted/deduplicated enum types, and `types/index.ts`.
 */
export function generateTypeFiles(document: OpenApiDocument): GeneratedFile[] {
  const schemas = document.components?.schemas ?? {}
  for (const name of Object.keys(schemas)) {
    assertTypeName(name, 'Schema name')
  }

  const schemaNames = new Set(Object.keys(schemas))
  const enumRegistry = buildEnumRegistry(document)

  const extractedEnumNames = [...enumRegistry.definitions.keys()]
    .filter((name) => !schemaNames.has(name))
    .sort((a, b) => a.localeCompare(b))

  for (const name of extractedEnumNames) {
    assertTypeName(name, 'Enum name')
  }

  const schemaFiles: GeneratedFile[] = [...schemaNames]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({
      relativePath: `types/${name}.ts`,
      contents: renderTypeFile(name, schemas[name] ?? {}, enumRegistry),
    }))

  const enumFiles: GeneratedFile[] = extractedEnumNames.map((name) => {
    const definition = enumRegistry.definitions.get(name)!
    return {
      relativePath: `types/${name}.ts`,
      contents: renderEnumTypeFile(name, definition.values),
    }
  })

  const indexNames = [...schemaNames, ...extractedEnumNames].sort((a, b) => a.localeCompare(b))

  return [
    ...schemaFiles,
    ...enumFiles,
    {
      relativePath: 'types/index.ts',
      contents: renderTypesIndexFile(indexNames),
    },
  ]
}
