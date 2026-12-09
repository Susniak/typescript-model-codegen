import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { loadGeneratorConfig } from '../src/config/loadGeneratorConfig.ts'

const fileName = 'typescript-model-codegen.config.json'

describe('loadGeneratorConfig', () => {
  it('resolves paths from the config file and lets overrides win', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'codegen-config-'))
    const nested = path.join(root, 'nested')
    await mkdir(nested)
    await writeFile(
      path.join(root, fileName),
      JSON.stringify({ input: './specs/openapi.json', outDir: 'src/generated' }),
    )
    await writeFile(path.join(nested, fileName), JSON.stringify({ input: './local.json' }))

    const fromFile = await loadGeneratorConfig({ cwd: root })
    assert.equal(fromFile.input, path.join(root, 'specs/openapi.json'))
    assert.equal(fromFile.outDir, path.join(root, 'src/generated'))

    const nearest = await loadGeneratorConfig({ cwd: nested })
    assert.equal(nearest.input, path.join(nested, 'local.json'))
    assert.equal(nearest.outDir, path.join(nested, 'generated'))

    const overridden = await loadGeneratorConfig({
      cwd: nested,
      input: './override.json',
      outDir: 'out',
    })
    assert.equal(overridden.input, path.join(nested, 'override.json'))
    assert.equal(overridden.outDir, path.join(nested, 'out'))

    const absolute = await loadGeneratorConfig({
      cwd: root,
      configPath: path.join(root, fileName),
      input: 'https://example.com/openapi.json',
      outDir: path.join(root, 'absolute-out'),
    })
    assert.equal(absolute.input, 'https://example.com/openapi.json')
    assert.equal(absolute.outDir, path.join(root, 'absolute-out'))
  })

  it('uses the built-in outDir when no config file exists', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'codegen-config-none-'))
    const config = await loadGeneratorConfig({ cwd: root, input: 'openapi.json' })
    assert.equal(config.input, path.join(root, 'openapi.json'))
    assert.equal(config.outDir, path.join(root, 'generated'))
  })

  it('stops when input is missing, the file is missing, or the file is not strict', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'codegen-config-bad-'))
    await assert.rejects(() => loadGeneratorConfig({ cwd: root }), /Missing OpenAPI input/)
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: 'missing.json', input: 'openapi.json' }),
      /Config file not found/,
    )

    const filePath = path.join(root, fileName)
    await writeFile(filePath, '{')
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: filePath }),
      /not valid JSON/,
    )

    await writeFile(filePath, '[]')
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: filePath }),
      /JSON object/,
    )

    await writeFile(filePath, JSON.stringify({ input: './openapi.json', extra: true }))
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: filePath }),
      /unknown field/,
    )

    await writeFile(filePath, JSON.stringify({ input: '   ' }))
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: filePath }),
      /non-empty string/,
    )

    await writeFile(filePath, JSON.stringify({ input: 1 }))
    await assert.rejects(
      () => loadGeneratorConfig({ cwd: root, configPath: filePath }),
      /non-empty string/,
    )
  })
})
