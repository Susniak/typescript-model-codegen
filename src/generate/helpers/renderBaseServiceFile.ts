import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/**
 * Generic service base: owns config and an initialized fetch caller.
 * Uses `config.Fetch` when provided, otherwise `ApiFetch`.
 */
export function renderBaseServiceFile(generatedAt: Date): string {
  return renderNamedTemplate('helpers/BaseService.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
  })
}
