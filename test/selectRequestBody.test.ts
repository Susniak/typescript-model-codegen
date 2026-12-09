import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { selectRequestBody } from '../src/generate/services/selectRequestBody.ts'

describe('selectRequestBody', () => {
  it('types application/json from its schema', () => {
    assert.deepEqual(
      selectRequestBody({
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      }),
      {
        encoding: 'json',
        contentType: 'application/json',
        type: { text: 'Pet', refs: ['Pet'] },
      },
    )
  })

  it('keeps a vendor json media type and still uses the schema', () => {
    assert.deepEqual(
      selectRequestBody({
        'application/problem+json': {
          schema: {
            type: 'object',
            properties: { title: { type: 'string' } },
            required: ['title'],
          },
        },
      })?.contentType,
      'application/problem+json',
    )
    assert.equal(
      selectRequestBody({
        'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } },
      })?.encoding,
      'json',
    )
  })

  it('prefers json when text is also declared', () => {
    assert.equal(
      selectRequestBody({
        'text/plain': { schema: { type: 'string' } },
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      })?.encoding,
      'json',
    )
  })

  it('types text as string and drops parameters such as charset', () => {
    assert.deepEqual(
      selectRequestBody({
        'text/plain; charset=utf-8': { schema: { type: 'object' } },
      }),
      { encoding: 'text', contentType: 'text/plain', type: { text: 'string', refs: [] } },
    )
  })

  it('prefers text/plain over another text type', () => {
    assert.equal(
      selectRequestBody({
        'text/csv': { schema: { type: 'string' } },
        'text/plain': { schema: { type: 'string' } },
      })?.contentType,
      'text/plain',
    )
  })

  it('uses another text type when text/plain is absent', () => {
    assert.deepEqual(selectRequestBody({ 'text/csv': {} }), {
      encoding: 'text',
      contentType: 'text/csv',
      type: { text: 'string', refs: [] },
    })
  })

  it('types application/octet-stream as Blob', () => {
    assert.deepEqual(
      selectRequestBody({
        'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
      }),
      {
        encoding: 'binary',
        contentType: 'application/octet-stream',
        type: { text: 'Blob', refs: [] },
      },
    )
  })

  it('falls through to text when json has no schema', () => {
    assert.equal(
      selectRequestBody({
        'application/json': {},
        'text/plain': { schema: { type: 'string' } },
      })?.encoding,
      'text',
    )
  })

  it('returns no body when the only json content has no schema', () => {
    assert.equal(selectRequestBody({ 'application/json': {} }), undefined)
    assert.equal(selectRequestBody(undefined), undefined)
    assert.equal(selectRequestBody({}), undefined)
  })

  it('prefers application/json over an earlier vendor json type', () => {
    assert.equal(
      selectRequestBody({
        'application/vnd.api+json': { schema: { type: 'string' } },
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      })?.contentType,
      'application/json',
    )
  })

  it('uses a vendor json schema when application/json has none', () => {
    assert.equal(
      selectRequestBody({
        'application/json': {},
        'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } },
      })?.contentType,
      'application/problem+json',
    )
  })

  it('rejects a content type that is not a media type', () => {
    assert.throws(
      () => selectRequestBody({ 'not a type': {} }),
      /Unsupported request body content type/,
    )
  })

  it('lists each unsupported content type once', () => {
    assert.throws(
      () =>
        selectRequestBody({
          'application/xml': { schema: { type: 'string' } },
          'application/xml; charset=utf-8': { schema: { type: 'string' } },
        }),
      /Unsupported request body content type: application\/xml$/,
    )
  })

  it('stops on multipart and on other non-json content', () => {
    assert.throws(
      () => selectRequestBody({ 'multipart/form-data': { schema: { type: 'object' } } }),
      /Unsupported request body content type: multipart\/form-data/,
    )
    assert.throws(
      () => selectRequestBody({ 'application/xml': { schema: { type: 'string' } } }),
      /Unsupported request body content type: application\/xml/,
    )
  })
})
