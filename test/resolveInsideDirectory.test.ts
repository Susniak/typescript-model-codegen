import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it } from 'node:test'

import {
  isInsideDirectory,
  resolveInsideDirectory,
} from '../src/generate/resolveInsideDirectory.ts'

const root = path.resolve('/tmp/codegen-out')

describe('resolveInsideDirectory', () => {
  it('resolves a nested relative path inside the root', () => {
    assert.equal(resolveInsideDirectory(root, 'types/Note.ts'), path.join(root, 'types/Note.ts'))
  })

  it('rejects a path that climbs out of the root', () => {
    assert.throws(
      () => resolveInsideDirectory(root, 'types/../../secret.txt'),
      /Path escapes the directory/,
    )
  })

  it('rejects an absolute path', () => {
    assert.throws(
      () => resolveInsideDirectory(root, path.resolve('/etc/passwd')),
      /Path must stay inside the directory/,
    )
  })

  it('rejects a null byte', () => {
    assert.throws(() => resolveInsideDirectory(root, 'types/Note\0.ts'), /null byte/)
  })

  it('treats a sibling named ..hidden as inside the directory', () => {
    const parent = path.resolve('/tmp/codegen-parent')
    assert.equal(isInsideDirectory(parent, path.join(parent, '..hidden')), true)
  })

  it('rejects an empty path and a directory compared with itself', () => {
    assert.equal(isInsideDirectory(root, root), false)
    assert.equal(isInsideDirectory(root, `${root}${path.sep}.`), false)
    assert.throws(() => resolveInsideDirectory(root, '   '), /must not be empty/)
  })
})
