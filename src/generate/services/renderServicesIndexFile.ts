import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/** Aggregates domain service classes only. */
export function renderServicesIndexFile(domains: string[]): string {
  return renderNamedTemplate('services/servicesIndex.tmpl', {
    header: renderGeneratedFileHeader(),
    domains: domains.map((name) => ({ name })),
  })
}
