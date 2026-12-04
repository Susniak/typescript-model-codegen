import { renderApiClientFile } from '@/generate/client/renderApiClientFile.js'
import { renderRootIndexFile } from '@/generate/client/renderRootIndexFile.js'
import { collectServiceOperations } from '@/generate/services/collectServiceOperations.js'
import { groupOperationsByDomain } from '@/generate/services/groupOperationsByDomain.js'
import type { GeneratedFile } from '@/models/GeneratedFile.js'
import type { OpenApiDocument } from '@/models/OpenApiDocument.js'

/**
 * Emits root `ApiClient.ts` and package `index.ts`.
 */
export function generateClientFiles(document: OpenApiDocument, generatedAt: Date): GeneratedFile[] {
  const operations = collectServiceOperations(document)
  const domains = [...groupOperationsByDomain(operations).keys()]

  return [
    {
      relativePath: 'ApiClient.ts',
      contents: renderApiClientFile(domains, generatedAt),
    },
    {
      relativePath: 'index.ts',
      contents: renderRootIndexFile(domains, generatedAt),
    },
  ]
}
