import { renderApiErrorFile } from '@/generate/helpers/renderApiErrorFile.js'
import { renderApiFetchFile } from '@/generate/helpers/renderApiFetchFile.js'
import { renderApiFetchRequestFile } from '@/generate/helpers/renderApiFetchRequestFile.js'
import { renderBaseServiceFile } from '@/generate/helpers/renderBaseServiceFile.js'
import { renderClientConfigFile } from '@/generate/helpers/renderClientConfigFile.js'
import { renderHelpersIndexFile } from '@/generate/helpers/renderHelpersIndexFile.js'
import type { GeneratedFile } from '@/models/GeneratedFile.js'

/**
 * Emits shared helpers under `helpers/` plus `helpers/index.ts`.
 */
export function generateHelperFiles(): GeneratedFile[] {
  return [
    {
      relativePath: 'helpers/ClientConfig.ts',
      contents: renderClientConfigFile(),
    },
    {
      relativePath: 'helpers/ApiFetchRequest.ts',
      contents: renderApiFetchRequestFile(),
    },
    {
      relativePath: 'helpers/ApiError.ts',
      contents: renderApiErrorFile(),
    },
    {
      relativePath: 'helpers/ApiFetch.ts',
      contents: renderApiFetchFile(),
    },
    {
      relativePath: 'helpers/BaseService.ts',
      contents: renderBaseServiceFile(),
    },
    {
      relativePath: 'helpers/index.ts',
      contents: renderHelpersIndexFile(),
    },
  ]
}
