#!/usr/bin/env node
import { CliHelpError, cliHelpText } from '@/cli/cliHelp.js'
import { parseCliArgs } from '@/cli/parseCliArgs.js'
import { loadGeneratorConfig } from '@/config/loadGeneratorConfig.js'
import { runGenerate } from '@/cli/runGenerate.js'

async function main(): Promise<void> {
  try {
    const overrides = parseCliArgs(process.argv.slice(2))
    const config = await loadGeneratorConfig(overrides)
    await runGenerate(config)
  } catch (error) {
    if (error instanceof CliHelpError) {
      console.log(cliHelpText)
      return
    }
    throw error
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`typescript-model-codegen failed: ${message}`)
  process.exitCode = 1
})
