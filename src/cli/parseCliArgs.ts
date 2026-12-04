import { CliHelpError } from '@/cli/cliHelp.js'
import type { GeneratorConfigOverrides } from '@/config/loadGeneratorConfig.js'

/**
 * Parses `--config`, `--input`, and `--out`.
 * `--help` / `-h` throw `CliHelpError` so the CLI can print usage and exit 0.
 * Omitted flags stay unset so the config file and built-in defaults can apply.
 */
export function parseCliArgs(argv: string[]): GeneratorConfigOverrides {
  const overrides: GeneratorConfigOverrides = {}

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === undefined) {
      continue
    }

    if (arg === '--help' || arg === '-h') {
      throw new CliHelpError()
    }

    if (arg === '--config' || arg === '--input' || arg === '--out') {
      const value = readOptionValue(arg, argv[i + 1])
      if (arg === '--config') {
        overrides.configPath = value
      } else if (arg === '--input') {
        overrides.input = value
      } else {
        overrides.outDir = value
      }
      i += 1
      continue
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown option "${arg}". Run typescript-model-codegen --help.`)
    }

    throw new Error(
      `Unexpected argument "${arg}". Use --config, --input, and --out. See typescript-model-codegen --help.`,
    )
  }

  return overrides
}

function readOptionValue(flag: string, next: string | undefined): string {
  if (next === undefined || next.startsWith('-')) {
    throw new Error(`${flag} needs a value. Example: ${flag} ./openapi.json`)
  }

  return next
}
