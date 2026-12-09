import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CliHelpError } from '../src/cli/cliHelp.ts'
import { parseCliArgs } from '../src/cli/parseCliArgs.ts'

describe('parseCliArgs', () => {
  it('defaults check to false and accepts --check beside the other flags', () => {
    assert.equal(parseCliArgs([]).check, false)
    assert.deepEqual(
      parseCliArgs(['--check', '--input', './openapi.json', '--out', 'src/generated']),
      {
        check: true,
        input: './openapi.json',
        outDir: 'src/generated',
      },
    )
  })

  it('still prints help for --help and rejects an unknown option', () => {
    assert.throws(() => parseCliArgs(['--check', '--help']), CliHelpError)
    assert.throws(() => parseCliArgs(['--check-now']), /Unknown option "--check-now"/)
  })

  it('reads --config and ignores empty slots in the argument list', () => {
    assert.deepEqual(parseCliArgs(['--config', './codegen.json']), {
      check: false,
      configPath: './codegen.json',
    })
    const sparse = ['--check']
    sparse.length = 3
    assert.equal(parseCliArgs(sparse).check, true)
  })

  it('rejects a bare path and a flag without a value', () => {
    assert.throws(() => parseCliArgs(['openapi.json']), /Unexpected argument "openapi.json"/)
    assert.throws(() => parseCliArgs(['--input']), /--input needs a value/)
    assert.throws(() => parseCliArgs(['--out', '--check']), /--out needs a value/)
  })
})
