import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { toCamelCase } from '../src/generate/services/toCamelCase.ts'
import { resolveTypeReference } from '../src/generate/services/resolveTypeReference.ts'
import { selectResponseContent } from '../src/generate/services/selectResponseContent.ts'
import { resolveRefName } from '../src/generate/types/resolveRefName.ts'

describe('small generator edges', () => {
  it('camel-cases an empty name and types a missing schema as unknown', () => {
    assert.equal(toCamelCase(''), '')
    assert.deepEqual(resolveTypeReference(undefined), { text: 'unknown', refs: [] })
  })

  it('rejects a schema ref that is not one component name', () => {
    assert.throws(() => resolveRefName('Pet'), /Unsupported schema \$ref/)
    assert.throws(() => resolveRefName('#/components/schemas/'), /Unsupported schema \$ref/)
    assert.throws(() => resolveRefName('#/components/schemas/Pet/Id'), /Unsupported schema \$ref/)
  })

  it('types an empty response as void and rejects a repeated unsupported type once', () => {
    assert.deepEqual(selectResponseContent({}), {
      encoding: 'empty',
      type: { text: 'void', refs: [] },
    })
    assert.equal(
      selectResponseContent({
        'application/vnd.api+json': { schema: { type: 'string' } },
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      })?.type.text,
      'Pet',
    )
    assert.throws(
      () =>
        selectResponseContent({
          'application/xml': {},
          'application/xml; charset=utf-8': {},
        }),
      /Unsupported response content type: application\/xml$/,
    )
  })
})
