import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import {
  diffGeneratedOutput,
  formatGeneratedOutputDiff,
} from '../src/generate/compareGeneratedOutput.ts'

const execFileAsync = promisify(execFile)

describe('diffGeneratedOutput', () => {
  it('ignores a root .gitkeep and reports missing, changed, extra, and empty directories', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-diff-'))
    const outDir = path.join(parent, 'generated')
    try {
      await mkdir(path.join(outDir, 'types'), { recursive: true })
      await writeFile(path.join(outDir, '.gitkeep'), '')
      await writeFile(path.join(outDir, 'types/Note.ts'), 'export type Note = string\n')
      await writeFile(path.join(outDir, 'stale.ts'), 'old')
      await mkdir(path.join(outDir, 'empty'))

      const diff = await diffGeneratedOutput(outDir, [
        { relativePath: 'types/Note.ts', contents: 'export type Note = string\n' },
        { relativePath: 'types/Missing.ts', contents: 'export type Missing = string\n' },
      ])

      assert.equal(diff.directoryMissing, false)
      assert.deepEqual(diff.missing, ['types/Missing.ts'])
      assert.deepEqual(diff.changed, [])
      assert.deepEqual(diff.extra, ['empty/', 'stale.ts'])

      await writeFile(path.join(outDir, 'types/Note.ts'), 'export type Note = number\n')
      const changed = await diffGeneratedOutput(outDir, [
        { relativePath: 'types/Note.ts', contents: 'export type Note = string\n' },
      ])
      assert.deepEqual(changed.changed, ['types/Note.ts'])
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('treats a missing directory as a difference and does not follow a symlink', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-diff-miss-'))
    const outDir = path.join(parent, 'generated')
    const outside = path.join(parent, 'outside.ts')
    try {
      const missing = await diffGeneratedOutput(outDir, [
        { relativePath: 'index.ts', contents: 'export {}\n' },
      ])
      assert.equal(missing.directoryMissing, true)
      assert.deepEqual(missing.missing, [])

      await mkdir(outDir)
      await writeFile(outside, 'secret')
      await symlink(outside, path.join(outDir, 'linked.ts'))
      const linked = await diffGeneratedOutput(outDir, [])
      assert.deepEqual(linked.extra, ['linked.ts'])
      assert.equal(await readFile(outside, 'utf8'), 'secret')
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('rejects a duplicate path and describes every kind of difference', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-diff-dup-'))
    const outDir = path.join(parent, 'generated')
    try {
      await mkdir(outDir)
      await assert.rejects(
        () =>
          diffGeneratedOutput(outDir, [
            { relativePath: 'index.ts', contents: 'a' },
            { relativePath: 'index.ts', contents: 'b' },
          ]),
        /Duplicate generated path: index\.ts/,
      )

      assert.match(
        formatGeneratedOutputDiff(outDir, {
          directoryMissing: true,
          missing: [],
          changed: [],
          extra: [],
        }),
        /directory does not exist/,
      )
      assert.match(
        formatGeneratedOutputDiff(outDir, {
          directoryMissing: false,
          missing: ['a.ts'],
          changed: ['b.ts'],
          extra: ['c.ts'],
        }),
        /missing a\.ts[\s\S]*changed b\.ts[\s\S]*extra c\.ts/,
      )

      await execFileAsync('mkfifo', [path.join(outDir, 'pipe')])
      const piped = await diffGeneratedOutput(outDir, [])
      assert.deepEqual(piped.extra, ['pipe'])
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})
