import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/**
 * Shared fetch caller bound to `ClientConfig.baseUrl`.
 * Users may subclass and pass the class via `ClientConfig.Fetch`.
 */
export function renderApiFetchFile(generatedAt: Date): string {
  return renderNamedTemplate('helpers/ApiFetch.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
  })
}
