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
      { text: 'Pet | void', refs: ['Pet'], encodings: ['json', 'empty'] },
    )
  })

  it('keeps 204 as void even when that response also declares a schema', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': pet,
        '204': pet,
      }),
      { text: 'Pet | void', refs: ['Pet'], encodings: ['json', 'empty'] },
    )
  })

  it('unions distinct success payloads and sorts their schema refs', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '201': created,
        '200': pet,
      }),
      { text: 'Pet | Created', refs: ['Created', 'Pet'], encodings: ['json'] },
    )
  })

  it('drops a repeated success type', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': pet,
        '201': pet,
      }),
      { text: 'Pet', refs: ['Pet'], encodings: ['json'] },
    )
  })

  it('uses void for an empty success and places it by status code', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '201': pet,
        '200': { description: 'empty' },
      }),
      { text: 'void | Pet', refs: ['Pet'], encodings: ['empty', 'json'] },
    )
  })

  it('returns void when every success is empty', () => {
    assert.deepEqual(resolveOperationResponseType({ '204': { description: 'empty' } }), {
      text: 'void',
      refs: [],
      encodings: ['empty'],
    })
    assert.deepEqual(
      resolveOperationResponseType({
        '200': { description: 'empty' },
        '204': { description: 'empty' },
      }),
      { text: 'void', refs: [], encodings: ['empty'] },
    )
  })

  it('returns unknown when there is no success response', () => {
    assert.deepEqual(resolveOperationResponseType(undefined), {
      text: 'unknown',
      refs: [],
      encodings: ['json', 'empty'],
    })
    assert.deepEqual(resolveOperationResponseType({ '404': pet }), {
      text: 'unknown',
      refs: [],
      encodings: ['json', 'empty'],
    })
  })

  it('wraps a success union before adding void', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': jsonResponse({
          oneOf: [{ $ref: '#/components/schemas/Pet' }, { $ref: '#/components/schemas/PetStatus' }],
        }),
        '204': { description: 'empty' },
      }),
      {
        text: '(Pet | PetStatus) | void',
        refs: ['Pet', 'PetStatus'],
        encodings: ['json', 'empty'],
      },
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

  it('treats 2XX as a success status', () => {
    assert.deepEqual(resolveOperationResponseType({ '2XX': pet }), {
      text: 'Pet',
      refs: ['Pet'],
      encodings: ['json'],
    })
  })

  it('uses default when no success status is documented', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '404': { description: 'missing' },
        default: pet,
      }),
      { text: 'Pet', refs: ['Pet'], encodings: ['json'] },
    )
  })

  it('leaves default out of the union when a success status exists', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': pet,
        default: created,
      }),
      { text: 'Pet', refs: ['Pet'], encodings: ['json'] },
    )
  })

  it('types text and problem+json successes and stops on xml', () => {
    assert.deepEqual(
      resolveOperationResponseType({
        '200': {
          description: 'ok',
          content: { 'text/plain': { schema: { type: 'string' } } },
        },
      }),
      { text: 'string', refs: [], encodings: ['text'] },
    )
    assert.deepEqual(
      resolveOperationResponseType({
        '200': {
          description: 'ok',
          content: {
            'application/problem+json': { schema: { $ref: '#/components/schemas/Pet' } },
          },
        },
      }),
      { text: 'Pet', refs: ['Pet'], encodings: ['json'] },
    )
    assert.deepEqual(
      resolveOperationResponseType({
        '200': {
          description: 'ok',
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
        },
      }),
      { text: 'Blob', refs: [], encodings: ['binary'] },
    )
    assert.deepEqual(
      resolveOperationResponseType({
        '200': { description: 'ok', content: { 'application/json': {} } },
      }),
      { text: 'unknown', refs: [], encodings: ['json'] },
    )
    assert.throws(
      () =>
        resolveOperationResponseType({
          '200': {
            description: 'ok',
            content: { 'application/xml': { schema: { type: 'string' } } },
          },
        }),
      /Unsupported response content type: application\/xml/,
    )
  })
})
