import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { schemaToTypeExpression } from '../src/generate/types/schemaToTypeExpression.ts'

describe('schemaToTypeExpression', () => {
  it('intersects allOf with properties written beside it', () => {
    const expression = schemaToTypeExpression({
      allOf: [{ $ref: '#/components/schemas/Pet' }],
      properties: { extra: { type: 'string' } },
      required: ['extra'],
    })

    assert.equal(expression.text, 'Pet & {\n  extra: string\n}')
    assert.deepEqual([...expression.refs], ['Pet'])
  })

  it('keeps a required name that has no local property schema', () => {
    const expression = schemaToTypeExpression({
      allOf: [{ $ref: '#/components/schemas/Pet' }],
      required: ['name'],
    })

    assert.equal(expression.text, 'Pet & {\n  name: unknown\n}')
  })

  it('intersects oneOf with a sibling object', () => {
    const expression = schemaToTypeExpression({
      oneOf: [{ $ref: '#/components/schemas/Pet' }, { $ref: '#/components/schemas/Dog' }],
      properties: { kind: { type: 'string' } },
      required: ['kind'],
    })

    assert.equal(expression.text, '(Pet | Dog) & {\n  kind: string\n}')
  })

  it('keeps a plain allOf intersection', () => {
    const expression = schemaToTypeExpression({
      allOf: [{ $ref: '#/components/schemas/Pet' }, { $ref: '#/components/schemas/Toy' }],
    })

    assert.equal(expression.text, 'Pet & Toy')
  })

  it('widens an index signature so named fields stay assignable', () => {
    const expression = schemaToTypeExpression({
      type: 'object',
      required: ['id', 'note', 'meta', 'items', 'mixed'],
      properties: {
        id: { type: 'integer' },
        note: { type: 'string', nullable: true },
        meta: {
          type: 'object',
          required: ['a'],
          properties: { a: { type: 'string' } },
        },
        items: {
          type: 'array',
          items: { oneOf: [{ type: 'string' }, { type: 'number' }] },
        },
        mixed: {
          oneOf: [{ type: ['string', 'number'] }, { $ref: '#/components/schemas/Named' }],
        },
        label: { enum: ['a | b', 'c"d'] },
      },
      additionalProperties: { type: 'string' },
    })

    assert.match(expression.text, /\[key: string\]: string \| number \|/)
    assert.match(expression.text, /\| null/)
    assert.match(expression.text, /\| undefined/)
    assert.match(expression.text, /Named/)
    assert.match(expression.text, /a \\| b/)
  })

  it('uses unknown for an index when a field or the map has no type', () => {
    assert.match(
      schemaToTypeExpression({
        type: 'object',
        properties: { id: { type: 'integer' } },
        additionalProperties: {},
      }).text,
      /\[key: string\]: unknown/,
    )
    assert.match(
      schemaToTypeExpression({
        type: 'object',
        required: ['id', 'extra'],
        properties: { id: { type: 'integer' }, extra: {} },
        additionalProperties: { type: 'string' },
      }).text,
      /\[key: string\]: unknown/,
    )
    assert.match(
      schemaToTypeExpression({
        type: 'object',
        properties: { id: { type: 'integer' } },
        additionalProperties: { oneOf: [{ type: 'string' }, {}] },
      }).text,
      /\[key: string\]: unknown/,
    )
  })

  it('types a closed empty object as a map of never and keeps a required name', () => {
    assert.equal(
      schemaToTypeExpression({ type: 'object', additionalProperties: false }).text,
      'Record<string, never>',
    )
    assert.match(
      schemaToTypeExpression({ type: 'object', required: ['ghost'] }).text,
      /ghost: unknown/,
    )
  })

  it('unions several types and collects refs from each branch', () => {
    const expression = schemaToTypeExpression({
      type: ['object', 'array'],
      properties: { pet: { $ref: '#/components/schemas/Pet' } },
      items: { $ref: '#/components/schemas/Toy' },
    })

    assert.match(expression.text, /Pet/)
    assert.match(expression.text, /Toy\[\]|Array<Toy>|Toy/)
    assert.deepEqual([...expression.refs].sort(), ['Pet', 'Toy'])
  })

  it('inlines an enum when no registry is passed', () => {
    assert.equal(schemaToTypeExpression({ enum: ['a', null] }).text, '"a" | null')
  })

  it('adds undefined to an index signature when a field is optional', () => {
    assert.equal(
      schemaToTypeExpression({
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'integer' },
          note: { type: 'string' },
        },
        additionalProperties: { type: 'string' },
      }).text,
      '{\n  id: number\n  note?: string\n  [key: string]: string | number | undefined\n}',
    )
  })

  it('leaves undefined out of an index when every field is required or defaulted', () => {
    assert.equal(
      schemaToTypeExpression({
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'integer' },
          count: { type: 'integer', default: 0 },
        },
        additionalProperties: { type: 'string' },
      }).text,
      '{\n  count: number\n  id: number\n  [key: string]: string | number\n}',
    )
  })

  it('drops an allOf member that only repeats validation keywords', () => {
    assert.equal(
      schemaToTypeExpression({
        allOf: [{ type: 'number' }, { minimum: 0 }, { description: 'score' }],
      }).text,
      'number',
    )
    assert.equal(
      schemaToTypeExpression({
        allOf: [{ $ref: '#/components/schemas/Pet' }, { readOnly: true }, { pattern: '^a' }],
      }).text,
      'Pet',
    )
    assert.equal(
      schemaToTypeExpression({
        allOf: [{ $ref: '#/components/schemas/Pet' }, { type: 'string', pattern: '^a' }],
      }).text,
      'Pet & string',
    )
  })
})
