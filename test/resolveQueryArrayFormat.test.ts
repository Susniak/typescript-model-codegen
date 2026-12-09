import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { resolveQueryArrayFormat } from '../src/generate/services/resolveQueryArrayFormat.ts'
import type { JsonSchema } from '../src/models/JsonSchema.ts'
import type { OpenApiParameter } from '../src/models/OpenApiDocument.ts'

const labels: Record<string, JsonSchema> = {
  Labels: { type: 'array', items: { type: 'string' } },
  Tag: { type: 'string' },
}

function query(schema: JsonSchema, extra: Partial<OpenApiParameter> = {}): OpenApiParameter {
  return { name: 'tags', in: 'query', schema, ...extra }
}

describe('resolveQueryArrayFormat', () => {
  it('repeats a form array when explode is omitted', () => {
    assert.equal(
      resolveQueryArrayFormat(query({ type: 'array', items: { type: 'string' } }), undefined),
      'repeat',
    )
  })

  it('joins a form array when explode is false', () => {
    assert.equal(
      resolveQueryArrayFormat(
        query({ type: 'array', items: { type: 'integer' } }, { explode: false }),
        undefined,
      ),
      'csv',
    )
  })

  it('follows a schema $ref to an array', () => {
    assert.equal(
      resolveQueryArrayFormat(query({ $ref: '#/components/schemas/Labels' }), labels),
      'repeat',
    )
  })

  it('accepts nullable, enum, and ref item schemas', () => {
    assert.equal(
      resolveQueryArrayFormat(
        query({ type: 'array', items: { type: 'string', nullable: true } }),
        undefined,
      ),
      'repeat',
    )
    assert.equal(
      resolveQueryArrayFormat(
        query({ type: 'array', items: { type: 'string', enum: ['a', null, 1, true] } }),
        undefined,
      ),
      'repeat',
    )
    assert.equal(
      resolveQueryArrayFormat(
        query({ type: 'array', items: { $ref: '#/components/schemas/Tag' } }),
        labels,
      ),
      'repeat',
    )
  })

  it('leaves scalar parameters alone', () => {
    assert.equal(resolveQueryArrayFormat(query({ type: 'string' }), undefined), undefined)
  })

  it('rejects an array style other than form', () => {
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ type: 'array', items: { type: 'string' } }, { style: 'spaceDelimited' }),
          undefined,
        ),
      /Unsupported query parameter style for "tags": spaceDelimited/,
    )
  })

  it('accepts const, oneOf, and allOf items and ignores a missing schema', () => {
    assert.equal(
      resolveQueryArrayFormat(query({ type: 'array', items: { const: 'a' } }), undefined),
      'repeat',
    )
    assert.equal(
      resolveQueryArrayFormat(
        query({
          type: 'array',
          items: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
        }),
        undefined,
      ),
      'repeat',
    )
    assert.equal(
      resolveQueryArrayFormat(
        query({
          type: 'array',
          items: { allOf: [{ type: 'boolean' }, { description: 'flag' }] },
        }),
        undefined,
      ),
      'repeat',
    )
    assert.equal(resolveQueryArrayFormat({ name: 'q', in: 'query' }, undefined), undefined)
    assert.equal(resolveQueryArrayFormat(query({ items: { type: 'string' } }), undefined), 'repeat')
  })

  it('rejects arrays whose items are not primitive values', () => {
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ type: ['array', 'object'], items: { type: 'string' } }),
          undefined,
        ),
      /array items must be strings/,
    )
    assert.throws(
      () => resolveQueryArrayFormat(query({ type: 'array' }), undefined),
      /array items must be strings/,
    )
    assert.throws(
      () => resolveQueryArrayFormat(query({ type: 'array', items: [] }), undefined),
      /array items must be strings/,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(query({ type: 'array', items: { const: { a: 1 } } }), undefined),
      /array items must be strings/,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ type: 'array', items: { allOf: [{ description: 'only meta' }] } }),
          undefined,
        ),
      /array items must be strings/,
    )
  })

  it('treats a broken or cyclic schema ref as not an array', () => {
    assert.equal(resolveQueryArrayFormat(query({ $ref: '#/not/a/schema' }), undefined), undefined)
    assert.equal(
      resolveQueryArrayFormat(query({ $ref: '#/components/schemas/Missing' }), {}),
      undefined,
    )
    assert.equal(
      resolveQueryArrayFormat(query({ $ref: '#/components/schemas/Loop' }), {
        Loop: { $ref: '#/components/schemas/Loop' },
      }),
      undefined,
    )
  })

  it('rejects an object query schema', () => {
    const message = /Unsupported query parameter "tags": object schemas are not supported/
    assert.throws(
      () => resolveQueryArrayFormat(query({ type: 'object', nullable: true }), undefined),
      message,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ properties: { name: { type: 'string' } }, additionalProperties: false }),
          undefined,
        ),
      message,
    )
    assert.throws(
      () => resolveQueryArrayFormat(query({ additionalProperties: { type: 'string' } }), undefined),
      message,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(query({ $ref: '#/components/schemas/Filter' }), {
          Filter: { type: 'object', properties: { name: { type: 'string' } } },
        }),
      message,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ oneOf: [{ type: 'string' }, { type: 'object' }] }),
          undefined,
        ),
      message,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({ anyOf: [{ type: 'object', properties: { id: { type: 'integer' } } }] }),
          undefined,
        ),
      message,
    )
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({
            allOf: [
              { description: 'filter' },
              { type: 'object', properties: { q: { type: 'string' } } },
            ],
          }),
          undefined,
        ),
      message,
    )
  })

  it('leaves primitive unions and enum values as scalar query parameters', () => {
    assert.equal(
      resolveQueryArrayFormat(query({ type: 'string', enum: ['a'] }), undefined),
      undefined,
    )
    assert.equal(resolveQueryArrayFormat(query({ const: 'a' }), undefined), undefined)
    assert.equal(
      resolveQueryArrayFormat(
        query({ oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string' }] }),
        undefined,
      ),
      undefined,
    )
    assert.equal(
      resolveQueryArrayFormat(query({ allOf: [{ description: 'only meta' }] }), undefined),
      undefined,
    )
    assert.equal(
      resolveQueryArrayFormat(query({ $ref: '#/components/schemas/Tag' }), labels),
      undefined,
    )
    assert.equal(
      resolveQueryArrayFormat(
        query({ type: 'string', properties: { ignored: { type: 'string' } } }),
        undefined,
      ),
      undefined,
    )
  })

  it('rejects array items that are not strings, numbers, or booleans', () => {
    assert.throws(
      () =>
        resolveQueryArrayFormat(
          query({
            type: 'array',
            items: { type: 'object', properties: { id: { type: 'string' } } },
          }),
          undefined,
        ),
      /Unsupported query parameter "tags": array items must be strings, numbers, or booleans/,
    )
  })
})
