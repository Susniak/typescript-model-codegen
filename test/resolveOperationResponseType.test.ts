import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { resolveOperationResponseType } from '../src/generate/services/resolveOperationResponseType.ts'
import type { OpenApiResponse } from '../src/models/OpenApiDocument.ts'

function jsonResponse(schema: object): OpenApiResponse {
  return {
    description: 'ok',
    content: {
      'application/json': { schema },
    },
  }
}

const pet = jsonResponse({ $ref: '#/components/schemas/Pet' })
const created = jsonResponse({ $ref: '#/components/schemas/Created' })

describe('resolveOperationResponseType', () => {
  it('unions a model success with 204 in status-code order', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '204': { description: 'empty' },
        '200': pet,
      }),
      { text: 'Pet | void', refs: ['Pet'] },
    )
  })

  it('keeps 204 as void even when that response also declares a schema', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': pet,
        '204': pet,
      }),
      { text: 'Pet | void', refs: ['Pet'] },
    )
  })

  it('unions distinct success payloads and sorts their schema refs', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '201': created,
        '200': pet,
      }),
      { text: 'Pet | Created', refs: ['Created', 'Pet'] },
    )
  })

  it('drops a repeated success type', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': pet,
        '201': pet,
      }),
      { text: 'Pet', refs: ['Pet'] },
    )
  })

  it('uses void for an empty success and places it by status code', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '201': pet,
        '200': { description: 'empty' },
      }),
      { text: 'void | Pet', refs: ['Pet'] },
    )
  })

  it('returns void when every success is empty', () => {
    assert.deepEqual(resolveOperationResponseType({ '204': { description: 'empty' } }), {
      text: 'void',
      refs: [],
    })
    assert.deepEqual(
      resolveOperationResponseType({
        '200': { description: 'empty' },
        '204': { description: 'empty' },
      }),
      { text: 'void', refs: [] },
    )
  })

  it('returns unknown when there is no success response', () => {
    assert.deepEqual(resolveOperationResponseType(undefined), { text: 'unknown', refs: [] })
    assert.deepEqual(resolveOperationResponseType({ '404': pet }), { text: 'unknown', refs: [] })
  })

  it('wraps a success union before adding void', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': jsonResponse({
          oneOf: [{ $ref: '#/components/schemas/Pet' }, { $ref: '#/components/schemas/PetStatus' }],
        }),
        '204': { description: 'empty' },
      }),
      { text: '(Pet | PetStatus) | void', refs: ['Pet', 'PetStatus'] },
    )
  })

  it('stops when a response reference was not resolved', () => {
    assert.throws(
      () =>
        resolveOperationResponseType({
          '200': { $ref: '#/components/responses/Pet' },
        }),
      /Unresolved \$ref: #\/components\/responses\/Pet/,
    )
  })
})
