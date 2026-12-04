import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Shared client configuration object passed into every domain service. */
export function renderClientConfigFile(generatedAt: Date): string {
  return renderNamedTemplate('helpers/ClientConfig.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
  })
}
