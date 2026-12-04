import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { toCamelCase } from '@/generate/services/toCamelCase.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'

/**
 * Main API client at generated root: holds config and domain service instances.
 * Passes `() => this` into services so `getHeaders` can call other services.
 */
export function renderApiClientFile(domains: string[], generatedAt: Date): string {
  return renderNamedTemplate('client/ApiClient.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
    domains: domains.map((name) => ({
      name,
      camelName: toCamelCase(name),
    })),
  })
}
