import { renderApiFetchFile } from '@/generate/helpers/renderApiFetchFile.js'
import { renderApiFetchRequestFile } from '@/generate/helpers/renderApiFetchRequestFile.js'
import { renderBaseServiceFile } from '@/generate/helpers/renderBaseServiceFile.js'
import { renderClientConfigFile } from '@/generate/helpers/renderClientConfigFile.js'
import { renderHelpersIndexFile } from '@/generate/helpers/renderHelpersIndexFile.js'
import type { GeneratedFile } from '@/models/GeneratedFile.js'

/**
 * Emits shared helpers under `helpers/` plus `helpers/index.ts`.
 */
export function generateHelperFiles(generatedAt: Date): GeneratedFile[] {
  return [
    {
      relativePath: 'helpers/ClientConfig.ts',
      contents: renderClientConfigFile(generatedAt),
    },
    {
      relativePath: 'helpers/ApiFetchRequest.ts',
      contents: renderApiFetchRequestFile(generatedAt),
    },
    {
      relativePath: 'helpers/ApiFetch.ts',
      contents: renderApiFetchFile(generatedAt),
    },
    {
      relativePath: 'helpers/BaseService.ts',
      contents: renderBaseServiceFile(generatedAt),
    },
    {
      relativePath: 'helpers/index.ts',
      contents: renderHelpersIndexFile(generatedAt),
    },
  ]
}
