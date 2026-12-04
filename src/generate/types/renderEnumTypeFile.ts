import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'
import { formatLiteral } from '@/generate/types/formatLiteral.js'

/** Renders an extracted enum as `export type Name = 'a' | 'b'`. */
export function renderEnumTypeFile(name: string, values: unknown[], generatedAt: Date): string {
  return renderNamedTemplate('types/EnumTypeFile.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
    name,
    typeExpression: values.map((value) => formatLiteral(value)).join(' | '),
  })
}
