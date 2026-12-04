import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import {
  assertDirectoryIsSafeToReplace,
  assertSafeOutputDirectory,
} from '../src/generate/assertSafeOutputDirectory.ts'

const cwd = path.resolve('/work/app')
const home = path.resolve('/Users/dev')

describe('assertDirectoryIsSafeToReplace', () => {
  it('allows a dedicated folder inside the working directory', () => {
    assert.doesNotThrow(() =>
      assertDirectoryIsSafeToReplace(path.join(cwd, 'src/generated'), cwd, home),
    )
  })

  it('refuses the filesystem root, the home directory, and the working directory', () => {
    assert.throws(
      () => assertDirectoryIsSafeToReplace(path.parse(cwd).root, cwd, home),
      /filesystem root/,
    )
    assert.throws(() => assertDirectoryIsSafeToReplace(home, cwd, home), /home directory/)
    assert.throws(
      () => assertDirectoryIsSafeToReplace(path.dirname(home), cwd, home),
      /home directory/,
    )
    assert.throws(() => assertDirectoryIsSafeToReplace(cwd, cwd, home), /current working directory/)
    assert.throws(
      () => assertDirectoryIsSafeToReplace(path.dirname(cwd), cwd, home),
      /parent of it/,
    )
  })
})

describe('assertSafeOutputDirectory', () => {
  it('returns a real path for a new dedicated folder', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-safe-'))
    try {
      const outDir = path.join(parent, 'generated')
      const resolved = await assertSafeOutputDirectory(outDir)
      assert.equal(path.basename(resolved), 'generated')
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('refuses the home directory and a regular file', async () => {
    await assert.rejects(() => assertSafeOutputDirectory(os.homedir()), /home directory/)

    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-file-'))
    const filePath = path.join(parent, 'not-a-dir')
    try {
      await writeFile(filePath, 'x')
      await assert.rejects(() => assertSafeOutputDirectory(filePath), /not a directory/)
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})
