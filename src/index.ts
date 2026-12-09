#!/usr/bin/env node
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { CliHelpError, cliHelpText } from '@/cli/cliHelp.js'
import { parseCliArgs } from '@/cli/parseCliArgs.js'
import { runGenerate } from '@/cli/runGenerate.js'
import { loadGeneratorConfig } from '@/config/loadGeneratorConfig.js'

export async function runCli(argv: string[]): Promise<void> {
  try {
    const args = parseCliArgs(argv)
    const config = await loadGeneratorConfig(args)
    await runGenerate(config, { check: args.check })
  } catch (error) {
    if (error instanceof CliHelpError) {
      console.log(cliHelpText)
      return
    }
    throw error
  }
}

export function reportCliFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`typescript-model-codegen failed: ${message}`)
  process.exitCode = 1
}

export function isCliEntryPoint(entry = process.argv[1], moduleUrl = import.meta.url): boolean {
  if (entry === undefined) {
    return false
  }
  return moduleUrl === pathToFileURL(path.resolve(entry)).href
}

if (isCliEntryPoint()) {
  runCli(process.argv.slice(2)).catch(reportCliFailure)
}
