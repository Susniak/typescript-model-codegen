import { access, readFile } from 'node:fs/promises'
import path from 'node:path'

import { defaultGeneratorConfig } from '@/config/defaultGeneratorConfig.js'
import type { GeneratorConfig } from '@/models/GeneratorConfig.js'

export const generatorConfigFileName = 'typescript-model-codegen.config.json'

const configKeys = new Set(['input', 'outDir'])

export type GeneratorConfigOverrides = {
  /** Directory the search starts from. Defaults to `process.cwd()`. */
  cwd?: string
  /** Explicit config file. Skips the parent-directory search. */
  configPath?: string
  /** Wins over the config file and the built-in default. */
  input?: string
  /** Wins over the config file and the built-in default. */
  outDir?: string
}

type ConfigFileValues = {
  input?: string
  outDir?: string
}

/**
 * Resolves `input` and `outDir` from CLI overrides, then
 * `typescript-model-codegen.config.json`, then the built-in defaults.
 * Relative paths in the file are resolved from the file's directory.
 * Relative CLI paths are resolved from `cwd`.
 */
export async function loadGeneratorConfig(
  overrides: GeneratorConfigOverrides = {},
): Promise<GeneratorConfig> {
  const cwd = path.resolve(overrides.cwd ?? process.cwd())
  const configFile = await resolveConfigFile(cwd, overrides.configPath)
  const fromFile = configFile === undefined ? {} : await readConfigFile(configFile)
  const configBaseDir = configFile === undefined ? cwd : path.dirname(configFile)

  const input = firstDefined(overrides.input, fromFile.input)
  if (input === undefined) {
    throw new Error(
      'Missing OpenAPI input. Set "input" in typescript-model-codegen.config.json or pass --input.',
    )
  }
  const outDir = firstDefined(overrides.outDir, fromFile.outDir, defaultGeneratorConfig.outDir)
  if (outDir === undefined) {
    throw new Error('Missing output directory. Set "outDir" or pass --out.')
  }
  const inputBaseDir = overrides.input !== undefined ? cwd : configBaseDir
  const outBaseDir = overrides.outDir !== undefined ? cwd : configBaseDir

  return {
    input: resolveLocation(input, inputBaseDir),
    outDir: resolveLocation(outDir, outBaseDir),
  }
}

async function resolveConfigFile(
  cwd: string,
  configPath: string | undefined,
): Promise<string | undefined> {
  if (configPath !== undefined) {
    const absolute = path.resolve(cwd, configPath)
    try {
      await access(absolute)
    } catch {
      throw new Error(`Config file not found: ${absolute}`)
    }
    return absolute
  }

  return await findConfigFile(cwd)
}

async function findConfigFile(startDir: string): Promise<string | undefined> {
  let dir = path.resolve(startDir)
  const root = path.parse(dir).root

  while (true) {
    const candidate = path.join(dir, generatorConfigFileName)
    try {
      await access(candidate)
      return candidate
    } catch {
      if (dir === root) {
        return undefined
      }
      const parent = path.dirname(dir)
      if (parent === dir) {
        return undefined
      }
      dir = parent
    }
  }
}

async function readConfigFile(filePath: string): Promise<ConfigFileValues> {
  const rawText = await readFile(filePath, 'utf8')
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText) as unknown
  } catch {
    throw new Error(`${filePath} is not valid JSON`)
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${filePath} must be a JSON object with "input" and "outDir"`)
  }

  const record = parsed as Record<string, unknown>
  for (const key of Object.keys(record)) {
    if (!configKeys.has(key)) {
      throw new Error(`${filePath} has unknown field "${key}". Use "input" and "outDir" only.`)
    }
  }

  return {
    input: readConfigString(record.input, 'input', filePath),
    outDir: readConfigString(record.outDir, 'outDir', filePath),
  }
}

function readConfigString(value: unknown, key: string, filePath: string): string | undefined {
  if (value === undefined) {
    return undefined
  }
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${filePath} field "${key}" must be a non-empty string`)
  }
  return value
}

function firstDefined(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (value !== undefined) {
      return value
    }
  }
  return undefined
}

function resolveLocation(value: string, baseDir: string): string {
  if (value.startsWith('http://') || value.startsWith('https://') || path.isAbsolute(value)) {
    return value
  }
  return path.resolve(baseDir, value)
}
