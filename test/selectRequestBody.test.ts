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

  it('stops on a content type other than json, text, octet-stream, or multipart', () => {
    assert.throws(
      () => selectRequestBody({ 'application/xml': { schema: { type: 'string' } } }),
      /Unsupported request body content type: application\/xml/,
    )
  })

  it('types multipart fields and turns format binary into Blob', () => {
    assert.deepEqual(
      selectRequestBody({
        'multipart/form-data; charset=utf-8': {
          schema: {
            type: 'object',
            required: ['file'],
            properties: {
              file: { type: 'string', format: 'binary', nullable: true },
              name: { type: 'string' },
              count: { type: 'integer' },
              tags: { type: 'array', items: { type: 'string' } },
              meta: {
                type: 'object',
                required: ['id'],
                properties: { id: { type: 'string' } },
              },
              note: { type: 'string', format: 'byte' },
              photos: { type: 'array', items: { type: 'string', format: 'binary' } },
            },
          },
          encoding: { file: { contentType: 'image/png' } },
        },
      }),
      {
        encoding: 'form-data',
        contentType: 'multipart/form-data',
        type: {
          text: '{ count?: number; file: Blob | null; meta?: { id: string }; name?: string; note?: string; photos?: Blob[]; tags?: string[] }',
          refs: [],
        },
      },
    )
  })

  it('keeps a multipart $ref when no field is binary', () => {
    assert.deepEqual(
      selectRequestBody(
        {
          'multipart/form-data': {
            schema: { $ref: '#/components/schemas/Profile' },
          },
        },
        undefined,
        {
          Profile: {
            type: 'object',
            required: ['name'],
            properties: { name: { type: 'string' } },
          },
        },
      ),
      {
        encoding: 'form-data',
        contentType: 'multipart/form-data',
        type: { text: 'Profile', refs: ['Profile'] },
      },
    )
  })

  it('inlines a multipart $ref when a field is binary and records explode: false', () => {
    assert.deepEqual(
      selectRequestBody(
        {
          'application/xml': { schema: { type: 'string' } },
          'multipart/form-data': {
            schema: { $ref: '#/components/schemas/Upload' },
            encoding: {
              ids: { style: 'form', explode: false },
              meta: { contentType: 'application/json' },
            },
          },
        },
        undefined,
        {
          Upload: {
            type: 'object',
            required: ['file'],
            properties: {
              file: { type: 'string', format: 'binary' },
              meta: { $ref: '#/components/schemas/Meta' },
              ids: { type: 'array', items: { type: 'integer' } },
            },
          },
          Meta: {
            type: 'object',
            required: ['id'],
            properties: { id: { type: 'string' } },
          },
        },
      ),
      {
        encoding: 'form-data',
        contentType: 'multipart/form-data',
        type: { text: '{ file: Blob; ids?: number[]; meta?: Meta }', refs: ['Meta'] },
        commaSeparatedFields: ['ids'],
      },
    )
  })

  it('prefers json, text, and octet-stream over multipart', () => {
    assert.equal(
      selectRequestBody({
        'multipart/form-data': {
          schema: {
            type: 'object',
            properties: { file: { type: 'string', format: 'binary' } },
          },
        },
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      })?.encoding,
      'json',
    )
    assert.equal(
      selectRequestBody({
        'multipart/form-data': {
          schema: { type: 'object', properties: { name: { type: 'string' } } },
        },
        'text/plain': {},
      })?.encoding,
      'text',
    )
    assert.equal(
      selectRequestBody({
        'multipart/form-data': {
          schema: { type: 'object', properties: { name: { type: 'string' } } },
        },
        'application/octet-stream': {},
      })?.encoding,
      'binary',
    )
  })

  it('merges allOf, keeps a default required, and uses multipart when json has no schema', () => {
    assert.deepEqual(
      selectRequestBody({
        'multipart/form-data': {
          schema: {
            allOf: [
              {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string' } },
              },
              {
                type: 'object',
                properties: { file: { type: 'string', format: 'binary' } },
              },
            ],
          },
        },
      })?.type.text,
      '{ file?: Blob; name: string }',
    )
    assert.equal(
      selectRequestBody({
        'multipart/form-data': {
          schema: {
            type: 'object',
            properties: {
              file: { type: 'string', format: 'binary' },
              title: { type: 'string', default: 'draft' },
            },
          },
        },
      })?.type.text,
      '{ file?: Blob; title: string }',
    )
    assert.equal(
      selectRequestBody({
        'application/json': {},
        'multipart/form-data': {
          schema: { type: 'object', properties: { name: { type: 'string' } } },
        },
      })?.encoding,
      'form-data',
    )
  })

  it('stops when a multipart schema cannot be encoded', () => {
    assert.throws(
      () => selectRequestBody({ 'multipart/form-data': { schema: { type: 'object' } } }),
      /Unsupported multipart\/form-data body: schema must be an object with properties/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { file: { type: 'string', format: 'binary' } },
              additionalProperties: true,
            },
          },
        }),
      /additionalProperties are not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                meta: {
                  type: 'object',
                  properties: { file: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        }),
      /nested binary values are not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { tags: { type: 'array', items: { type: 'string' } } },
            },
            encoding: { tags: { style: 'spaceDelimited' } },
          },
        }),
      /style "spaceDelimited" is not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } },
            },
            encoding: { files: { explode: false } },
          },
        }),
      /explode: false is only supported for arrays of strings, numbers, or booleans/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { note: { type: 'string' } },
            },
            encoding: { note: { headers: { 'X-Trace': { description: 'trace' } } } },
          },
        }),
      /part headers are not supported/,
    )
    assert.throws(() => selectRequestBody({ 'multipart/form-data': {} }), /schema is required/)
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              oneOf: [{ type: 'object', properties: { name: { type: 'string' } } }],
            },
          },
        }),
      /oneOf and anyOf are not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: { type: 'object', properties: { name: { type: 'string' } } },
            encoding: { name: { allowReserved: true } },
          },
        }),
      /allowReserved is not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: { type: 'object', properties: { name: { type: 'string' } } },
            encoding: { name: { contentType: 'text/csv' } },
          },
        }),
      /content type "text\/csv" is not supported/,
    )
    assert.throws(
      () =>
        selectRequestBody({
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { file: { type: 'string', format: 'binary' } },
            },
            encoding: { file: { contentType: 'application/json' } },
          },
        }),
      /content type "application\/json" is not supported/,
    )
  })
})
