import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { loadTemplate } from '../src/generate/template/loadTemplate.ts'

describe('loadTemplate', () => {
  it('loads a template shipped with the package', () => {
    const source = loadTemplate('client/rootIndex.tmpl')
    assert.match(source, /ApiClient/)
  })

  it('rejects a path that leaves the templates directory', () => {
    assert.throws(() => loadTemplate('../package.json'), /Path escapes the directory/)
  })

  it('rejects a file that is not a template', () => {
    assert.throws(() => loadTemplate('client/rootIndex.txt'), /must be a \.tmpl file/)
  })
})
