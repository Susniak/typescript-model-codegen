import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Generic request shape used by the shared API fetch caller. */
export function renderApiFetchRequestFile(): string {
  return renderNamedTemplate('helpers/ApiFetchRequest.tmpl', {
    header: renderGeneratedFileHeader(),
  })
}
