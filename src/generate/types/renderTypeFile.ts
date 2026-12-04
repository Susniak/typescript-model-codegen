import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'
import { schemaToTypeExpression } from '@/generate/types/schemaToTypeExpression.js'
import type { EnumRegistry } from '@/models/EnumRegistry.js'
import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * Renders one schema as `types/{Name}.ts` with `export type {Name} = …`.
 * Sibling type imports always go through `./index`.
 */
export function renderTypeFile(
  name: string,
  schema: JsonSchema,
  generatedAt: Date,
  enumRegistry?: EnumRegistry,
): string {
  const expression = schemaToTypeExpression(schema, 0, {
    enumRegistry,
    selfName: name,
  })
  const typeRefs = [...expression.refs]
    .filter((ref) => ref !== name)
    .sort((a, b) => a.localeCompare(b))
    .map((refName) => ({ name: refName }))

  return renderNamedTemplate('types/TypeFile.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
    typeRefs,
    name,
    typeExpression: expression.text,
  })
}
