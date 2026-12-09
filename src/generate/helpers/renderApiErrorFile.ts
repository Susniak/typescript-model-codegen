import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Error thrown when a response cannot be returned as the operation result. */
export function renderApiErrorFile(): string {
  return renderNamedTemplate('helpers/ApiError.tmpl', {
    header: renderGeneratedFileHeader(),
  })
}
