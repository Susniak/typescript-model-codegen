import assert from 'node:assert/strict'
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { writeGeneratedFiles } from '../src/generate/writeGeneratedFiles.ts'

describe('writeGeneratedFiles', () => {
  it('replaces previous output, keeps .gitkeep, and writes only inside outDir', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-write-'))
    const outDir = path.join(parent, 'generated')
    try {
      await mkdir(outDir)
      await writeFile(path.join(outDir, '.gitkeep'), '')
      await writeFile(path.join(outDir, 'stale.txt'), 'old')

      await writeGeneratedFiles(outDir, [
        { relativePath: 'types/Note.ts', contents: 'export type Note = { id: string }\n' },
      ])

      assert.equal(
        await readFile(path.join(outDir, 'types/Note.ts'), 'utf8'),
        'export type Note = { id: string }\n',
      )
      await access(path.join(outDir, '.gitkeep'))
      await assert.rejects(() => access(path.join(outDir, 'stale.txt')))
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('rejects a relative path that escapes outDir and leaves existing files in place', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-escape-'))
    const outDir = path.join(parent, 'generated')
    const outside = path.join(parent, 'secret.txt')
    try {
      await mkdir(outDir)
      await writeFile(path.join(outDir, 'keep.txt'), 'keep')
      await writeFile(outside, 'secret')

      await assert.rejects(
        () =>
          writeGeneratedFiles(outDir, [
            { relativePath: '../secret.txt', contents: 'pwned' },
            { relativePath: 'types/Note.ts', contents: 'export type Note = string\n' },
          ]),
        /Path escapes the directory/,
      )

      assert.equal(await readFile(outside, 'utf8'), 'secret')
      assert.equal(await readFile(path.join(outDir, 'keep.txt'), 'utf8'), 'keep')
      await assert.rejects(() => access(path.join(outDir, 'types/Note.ts')))
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})
