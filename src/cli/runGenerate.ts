import { generateClientFiles } from '@/generate/generateClientFiles.js'
import { generateHelperFiles } from '@/generate/generateHelperFiles.js'
import { generateServiceFiles } from '@/generate/generateServiceFiles.js'
import { generateTypeFiles } from '@/generate/generateTypeFiles.js'
import { writeGeneratedFiles } from '@/generate/writeGeneratedFiles.js'
import { loadOpenApiSpec } from '@/load/loadOpenApiSpec.js'
import type { GeneratorConfig } from '@/models/GeneratorConfig.js'
import { parseOpenApiDocument } from '@/parse/parseOpenApiDocument.js'
import { resolveOpenApiDocument } from '@/parse/resolveOpenApiDocument.js'

/**
 * End-to-end codegen pipeline: load → parse → resolve refs → generate → write.
 */
export async function runGenerate(config: GeneratorConfig): Promise<void> {
  console.log(`Loading OpenAPI from ${config.input}`)
  const raw = await loadOpenApiSpec(config.input)
  const document = resolveOpenApiDocument(parseOpenApiDocument(raw))
  const generatedAt = new Date()

  console.log(
    `Parsed ${document.info.title} (${document.info.version}, OpenAPI ${document.openapi})`,
  )

  const files = [
    ...generateHelperFiles(generatedAt),
    ...generateTypeFiles(document, generatedAt),
    ...generateServiceFiles(document, generatedAt),
    ...generateClientFiles(document, generatedAt),
  ]

  await writeGeneratedFiles(config.outDir, files)

  console.log(`Wrote ${files.length} file(s) to ${config.outDir}`)
  for (const file of files) {
    console.log(`  - ${file.relativePath}`)
  }
}
