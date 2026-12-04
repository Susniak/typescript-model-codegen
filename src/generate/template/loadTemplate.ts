import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { resolveInsideDirectory } from '@/generate/resolveInsideDirectory.js'

const templateCache = new Map<string, string>()

/**
 * Loads a template from `templates/{relativePath}` next to the package root.
 * Works for both `tsx` (`src/`) and compiled `dist/` via `import.meta.url`.
 * `relativePath` cannot leave the templates directory.
 */
export function loadTemplate(relativePath: string): string {
  const cached = templateCache.get(relativePath)
  if (cached !== undefined) {
    return cached
  }

  const templatesDir = fileURLToPath(new URL('../../../templates/', import.meta.url))
  const absolutePath = resolveInsideDirectory(templatesDir, relativePath)
  if (path.extname(absolutePath) !== '.tmpl') {
    throw new Error(`Template path must be a .tmpl file: ${relativePath}`)
  }
  const contents = readFileSync(absolutePath, 'utf8')
  templateCache.set(relativePath, contents)
  return contents
}
