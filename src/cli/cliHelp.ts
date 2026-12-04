export class CliHelpError extends Error {
  constructor() {
    super('help')
    this.name = 'CliHelpError'
  }
}

export const cliHelpText = `typescript-model-codegen — generate a typed TypeScript client from OpenAPI 3 JSON

Usage:
  typescript-model-codegen [--config <file>] [--input <url-or-file>] [--out <dir>]

Options:
  --config    JSON file with "input" and "outDir".
              Default search: typescript-model-codegen.config.json in this directory
              and its parents. Paths inside the file are relative to the file.
  --input     OpenAPI JSON document. Overrides the config file.
              Required unless the config file sets "input".
  --out       Directory to write. Overrides the config file.
              Replaced on each run, except a .gitkeep file.
              Refuses the filesystem root, the home directory, the working
              directory, and any parent of those. Default: generated
  -h, --help  Show this help

A flag wins over the config file. "input" is required. "outDir" defaults to generated.

Examples:
  typescript-model-codegen --input ./openapi.json --out src/generated
  typescript-model-codegen --config ./typescript-model-codegen.config.json
`
