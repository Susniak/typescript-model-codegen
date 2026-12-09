import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const packageRoot = fileURLToPath(new URL('..', import.meta.url))

const spec = {
  openapi: '3.0.3',
  info: { title: 'Example', version: '1.0.0' },
  paths: {
    '/notes': {
      get: {
        operationId: 'listNotes',
        tags: ['Notes'],
        responses: { '204': { description: 'empty' } },
      },
    },
  },
}

describe('cli --check', () => {
  it('exits 0 when outDir matches and exits 1 without rewriting a drift', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-cli-check-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const notePath = path.join(outDir, 'types/index.ts')
    try {
      await writeFile(input, JSON.stringify(spec))

      const wrote = runCli(['--input', input, '--out', outDir])
      assert.equal(wrote.status, 0, wrote.stderr)

      const matched = runCli(['--input', input, '--out', outDir, '--check'])
      assert.equal(matched.status, 0, matched.stderr)
      assert.match(matched.stdout, /Output matches/)

      const original = await readFile(notePath, 'utf8')
      const edited = `${original}\n// edited\n`
      await writeFile(notePath, edited)

      const drifted = runCli(['--input', input, '--out', outDir, '--check'])
      assert.equal(drifted.status, 1)
      assert.match(drifted.stderr, /typescript-model-codegen failed:/)
      assert.match(drifted.stderr, /changed types\/index\.ts/)
      assert.equal(await readFile(notePath, 'utf8'), edited)
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})

function runCli(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/index.ts', ...args], {
    cwd: packageRoot,
    encoding: 'utf8',
  })
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}
