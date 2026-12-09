import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Aggregates generated schema types from sibling files. */
export function renderTypesIndexFile(names: string[]): string {
  return renderNamedTemplate('types/typesIndex.tmpl', {
    header: renderGeneratedFileHeader(),
    names: names.map((name) => ({ name })),
  })
}
