import { assertGeneratedOutputMatches } from '@/generate/compareGeneratedOutput.js'
import { generateClientFiles } from '@/generate/generateClientFiles.js'
import { generateHelperFiles } from '@/generate/generateHelperFiles.js'
import { generateServiceFiles } from '@/generate/generateServiceFiles.js'
import { generateTypeFiles } from '@/generate/generateTypeFiles.js'
import { writeGeneratedFiles } from '@/generate/writeGeneratedFiles.js'
import { loadOpenApiSpec } from '@/load/loadOpenApiSpec.js'
import type { GeneratorConfig } from '@/models/GeneratorConfig.js'
import { parseOpenApiDocument } from '@/parse/parseOpenApiDocument.js'
import { resolveOpenApiDocument } from '@/parse/resolveOpenApiDocument.js'

export type RunGenerateOptions = {
  /**
   * Build the client in memory and compare it with `outDir`.
   * Writes nothing. Throws when the directory does not match.
   */
  check?: boolean
}

/**
 * End-to-end codegen pipeline: load → parse → resolve refs → generate → write.
 * With `check`, the files stay in memory and are compared with `outDir`.
 */
export async function runGenerate(
  config: GeneratorConfig,
  options: RunGenerateOptions = {},
): Promise<void> {
  console.log(`Loading OpenAPI from ${config.input}`)
  const raw = await loadOpenApiSpec(config.input)
  const document = resolveOpenApiDocument(parseOpenApiDocument(raw))

  console.log(
    `Parsed ${document.info.title} (${document.info.version}, OpenAPI ${document.openapi})`,
  )

  const files = [
    ...generateHelperFiles(),
    ...generateTypeFiles(document),
    ...generateServiceFiles(document),
    ...generateClientFiles(document),
  ]

  if (options.check === true) {
    await assertGeneratedOutputMatches(config.outDir, files)
    console.log(`Output matches ${config.outDir} (${files.length} file(s))`)
    return
  }

  await writeGeneratedFiles(config.outDir, files)

  console.log(`Wrote ${files.length} file(s) to ${config.outDir}`)
  for (const file of files) {
    console.log(`  - ${file.relativePath}`)
  }
}
