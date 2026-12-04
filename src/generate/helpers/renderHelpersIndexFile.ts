import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Aggregates helper exports (config, fetch, base service). */
export function renderHelpersIndexFile(generatedAt: Date): string {
  return renderNamedTemplate('helpers/index.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
  })
}
