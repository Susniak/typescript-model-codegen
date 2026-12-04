import { collectServiceOperations } from '@/generate/services/collectServiceOperations.js'
import { groupOperationsByDomain } from '@/generate/services/groupOperationsByDomain.js'
import { renderServiceClassFile } from '@/generate/services/renderServiceClassFile.js'
import { renderServicesIndexFile } from '@/generate/services/renderServicesIndexFile.js'
import type { GeneratedFile } from '@/models/GeneratedFile.js'
import type { OpenApiDocument } from '@/models/OpenApiDocument.js'

/**
 * Emits one TypeScript class file per OpenAPI domain plus `services/index.ts`.
 */
export function generateServiceFiles(
  document: OpenApiDocument,
  generatedAt: Date,
): GeneratedFile[] {
  const operations = collectServiceOperations(document)
  const byDomain = groupOperationsByDomain(operations)
  const domains = [...byDomain.keys()]

  const files: GeneratedFile[] = domains.map((domain) => ({
    relativePath: `services/${domain}.ts`,
    contents: renderServiceClassFile(domain, byDomain.get(domain) ?? [], generatedAt),
  }))

  files.push({
    relativePath: 'services/index.ts',
    contents: renderServicesIndexFile(domains, generatedAt),
  })

  return files
}
