import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { renderTemplate } from '../src/generate/template/renderTemplate.ts'

describe('renderTemplate', () => {
  it('renders false, skips an empty list, and joins items', () => {
    assert.equal(renderTemplate('{{flag}}', { flag: false }), 'false')
    assert.equal(renderTemplate('{{#if items}}yes{{/if}}', { items: [] }), '')
    assert.equal(
      renderTemplate('{{#join names separator=", "}}{{this}}{{/join}}', { names: ['A', 'B'] }),
      'A, B',
    )
    assert.equal(
      renderTemplate('{{#if outer}}{{#if inner}}yes{{/if}}{{/if}}', { outer: true, inner: true }),
      'yes',
    )
  })

  it('stops on a broken template or a value of the wrong shape', () => {
    assert.throws(() => renderTemplate('{{#if name}}', {}), /Unclosed/)
    assert.throws(() => renderTemplate('{{missing}}', {}), /Missing template value "missing"/)
    assert.throws(
      () => renderTemplate('{{#each name}}{{this}}{{/each}}', {}),
      /Missing template value "name"/,
    )
    assert.throws(
      () => renderTemplate('{{#each name}}{{this}}{{/each}}', { name: 'nope' }),
      /must be an array/,
    )
    assert.throws(
      () => renderTemplate('{{#each name}}{{this}}{{/each}}', { name: [[]] }),
      /Nested raw arrays/,
    )
    assert.throws(
      () => renderTemplate('{{#if name}}{{name}}{{/if}}', { name: { nested: true } }),
      /must be a string/,
    )
  })
})
