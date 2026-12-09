import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Root barrel for the generated package: client, helpers, services, and types. */
export function renderRootIndexFile(domains: string[]): string {
  return renderNamedTemplate('client/rootIndex.tmpl', {
    header: renderGeneratedFileHeader(),
    domains: domains.map((name) => ({ name })),
  })
}
