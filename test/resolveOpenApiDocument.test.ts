import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { collectOperationParams } from '../src/generate/services/collectOperationParams.ts'
import { resolveOperationResponseType } from '../src/generate/services/resolveOperationResponseType.ts'
import type { OpenApiDocument } from '../src/models/OpenApiDocument.ts'
import { parseOpenApiDocument } from '../src/parse/parseOpenApiDocument.ts'
import { resolveOpenApiDocument } from '../src/parse/resolveOpenApiDocument.ts'

const petSchema = {
  type: 'object',
  properties: { id: { type: 'string' } },
  required: ['id'],
}

function parse(value: unknown): OpenApiDocument {
  return parseOpenApiDocument(JSON.stringify(value))
}

function base(extra: Record<string, unknown>): OpenApiDocument {
  return parse({
    openapi: '3.0.3',
    info: { title: 'Example', version: '1.0.0' },
    ...extra,
  })
}

describe('resolveOpenApiDocument', () => {
  it('inlines component parameters, request bodies, and responses onto the operation', () => {
    const parsed = base({
      paths: {
        '/pets/{petId}': {
          parameters: [{ $ref: '#/components/parameters/PetId' }],
          post: {
            parameters: [{ $ref: '#/components/parameters/Status' }],
            requestBody: { $ref: '#/components/requestBodies/Pet' },
            responses: {
              '200': { $ref: '#/components/responses/Pet' },
            },
          },
        },
      },
      components: {
        parameters: {
          PetId: {
            name: 'petId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
          Status: {
            name: 'status',
            in: 'query',
            schema: { $ref: '#/components/schemas/PetStatus' },
          },
        },
        requestBodies: {
          Pet: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
            },
          },
        },
        responses: {
          Pet: {
            description: 'A pet',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
            },
          },
        },
        schemas: {
          Pet: petSchema,
          PetStatus: { type: 'string' },
        },
      },
    })

    const before = structuredClone(parsed)
    const resolved = resolveOpenApiDocument(parsed)
    const operation = resolved.paths?.['/pets/{petId}']?.post

    assert.deepEqual(parsed, before)
    assert.equal(resolved.paths?.['/pets/{petId}']?.parameters, undefined)
    assert.deepEqual(operation?.parameters, [
      {
        name: 'petId',
        in: 'path',
        required: true,
        schema: { type: 'string' },
      },
      {
        name: 'status',
        in: 'query',
        schema: { $ref: '#/components/schemas/PetStatus' },
      },
    ])
    assert.deepEqual(operation?.requestBody, {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      },
    })
    assert.deepEqual(operation?.responses?.['200'], {
      description: 'A pet',
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      },
    })
  })

  it('applies path-item parameters to every operation and lets the operation override', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/pets/{id}': {
            parameters: [
              { name: 'id', in: 'path', schema: { type: 'string' } },
              { name: 'limit', in: 'query', schema: { type: 'integer' } },
            ],
            get: {
              parameters: [
                { name: 'id', in: 'path', schema: { type: 'integer' } },
                { name: 'q', in: 'query', schema: { type: 'string' } },
              ],
            },
            delete: {},
          },
        },
      }),
    )

    assert.deepEqual(resolved.paths?.['/pets/{id}']?.get?.parameters, [
      { name: 'id', in: 'path', schema: { type: 'integer' } },
      { name: 'limit', in: 'query', schema: { type: 'integer' } },
      { name: 'q', in: 'query', schema: { type: 'string' } },
    ])
    assert.deepEqual(resolved.paths?.['/pets/{id}']?.delete?.parameters, [
      { name: 'id', in: 'path', schema: { type: 'string' } },
      { name: 'limit', in: 'query', schema: { type: 'integer' } },
    ])
  })

  it('keeps parameters that share a name and differ by location', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/pets/{id}': {
            parameters: [{ name: 'id', in: 'path', schema: { type: 'string' } }],
            get: {
              parameters: [{ name: 'id', in: 'query', schema: { type: 'integer' } }],
            },
          },
        },
      }),
    )

    assert.deepEqual(resolved.paths?.['/pets/{id}']?.get?.parameters, [
      { name: 'id', in: 'path', schema: { type: 'string' } },
      { name: 'id', in: 'query', schema: { type: 'integer' } },
    ])
  })

  it('follows a chain of component references', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/pets/{petId}': {
            get: {
              parameters: [{ $ref: '#/components/parameters/Alias' }],
              requestBody: { $ref: '#/components/requestBodies/Alias' },
            },
          },
        },
        components: {
          parameters: {
            Alias: { $ref: '#/components/parameters/PetId' },
            PetId: { name: 'petId', in: 'path', schema: { type: 'string' } },
          },
          requestBodies: {
            Alias: { $ref: '#/components/requestBodies/Pet' },
            Pet: {
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
              },
            },
          },
        },
      }),
    )

    const operation = resolved.paths?.['/pets/{petId}']?.get
    assert.deepEqual(operation?.parameters, [
      { name: 'petId', in: 'path', schema: { type: 'string' } },
    ])
    assert.deepEqual(operation?.requestBody, {
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
      },
    })
  })

  it('decodes JSON Pointer tokens in component names', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/search': {
            get: {
              parameters: [{ $ref: '#/components/parameters/a~1b' }],
            },
          },
        },
        components: {
          parameters: {
            'a/b': { name: 'q', in: 'query', schema: { type: 'string' } },
          },
        },
      }),
    )

    assert.deepEqual(resolved.paths?.['/search']?.get?.parameters, [
      { name: 'q', in: 'query', schema: { type: 'string' } },
    ])
  })

  it('is idempotent', () => {
    const parsed = base({
      paths: {
        '/pets/{petId}': {
          parameters: [{ $ref: '#/components/parameters/PetId' }],
          get: {
            responses: { '200': { $ref: '#/components/responses/Pet' } },
          },
        },
      },
      components: {
        parameters: {
          PetId: { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
        },
        responses: {
          Pet: {
            description: 'A pet',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
            },
          },
        },
      },
    })

    const once = resolveOpenApiDocument(parsed)
    const twice = resolveOpenApiDocument(once)
    assert.deepEqual(once, twice)
  })

  it('stops on a missing, cyclic, or unsupported reference', () => {
    const missing = base({
      paths: {
        '/pets': { get: { parameters: [{ $ref: '#/components/parameters/Missing' }] } },
      },
    })
    assert.throws(
      () => resolveOpenApiDocument(missing),
      /Unresolved \$ref: #\/components\/parameters\/Missing/,
    )

    const cyclic = base({
      paths: {
        '/pets': { get: { parameters: [{ $ref: '#/components/parameters/A' }] } },
      },
      components: {
        parameters: {
          A: { $ref: '#/components/parameters/B' },
          B: { $ref: '#/components/parameters/A' },
        },
      },
    })
    assert.throws(
      () => resolveOpenApiDocument(cyclic),
      /Cyclic \$ref: #\/components\/parameters\/A/,
    )

    const unsupported = base({
      paths: {
        '/pets': { get: { requestBody: { $ref: '#/components/schemas/Pet' } } },
      },
    })
    assert.throws(
      () => resolveOpenApiDocument(unsupported),
      /Unsupported \$ref: #\/components\/schemas\/Pet/,
    )
  })

  it('keeps query style and explode on the resolved parameter', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/pets': {
            get: {
              parameters: [
                {
                  name: 'tags',
                  in: 'query',
                  style: 'form',
                  explode: false,
                  schema: { type: 'array', items: { type: 'string' } },
                },
              ],
            },
          },
        },
      }),
    )

    assert.deepEqual(resolved.paths?.['/pets']?.get?.parameters, [
      {
        name: 'tags',
        in: 'query',
        style: 'form',
        explode: false,
        schema: { type: 'array', items: { type: 'string' } },
      },
    ])
  })

  it('does not skip an unresolved parameter reference', () => {
    assert.throws(
      () => collectOperationParams([{ $ref: '#/components/parameters/PetId' }]),
      /Unresolved \$ref: #\/components\/parameters\/PetId/,
    )
  })

  it('stops when a path item is a reference', () => {
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({
            paths: {
              '/pets': { $ref: '#/paths/~1pets' },
            },
          }),
        ),
      /Unsupported \$ref: #\/paths\/~1pets/,
    )
  })

  it('turns a resolved 200 and 204 into Pet | void', () => {
    const resolved = resolveOpenApiDocument(
      base({
        paths: {
          '/pets/{petId}': {
            get: {
              responses: {
                '204': { description: 'empty' },
                '200': { $ref: '#/components/responses/Pet' },
              },
            },
          },
        },
        components: {
          responses: {
            Pet: {
              description: 'A pet',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
              },
            },
          },
        },
      }),
    )

    assert.deepEqual(
      resolveOperationResponseType(resolved.paths?.['/pets/{petId}']?.get?.responses),
      {
        text: 'Pet | void',
        refs: ['Pet'],
        encodings: ['json', 'empty'],
      },
    )
  })

  it('skips an empty path item and stops on a path item that is not an object', () => {
    const skipped = resolveOpenApiDocument(
      base({
        paths: {
          '/pets': null,
          '/dogs': { get: { responses: { '204': { description: 'empty' } } } },
        },
      }),
    )
    assert.equal(skipped.paths?.['/pets'], undefined)
    assert.throws(
      () => resolveOpenApiDocument(base({ paths: { '/pets': [] } })),
      /OpenAPI path item "\/pets" must be an object/,
    )
  })

  it('stops on a parameter, body, or response that cannot be resolved', () => {
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({ paths: { '/pets': { get: { parameters: { name: 'id' } } } } }),
        ),
      /parameters must be an array/,
    )
    assert.throws(
      () => resolveOpenApiDocument(base({ paths: { '/pets': { get: { parameters: [null] } } } })),
      /parameter must be an object/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({ paths: { '/pets': { get: { parameters: [{ name: 'id' }] } } } }),
        ),
      /missing string "name" or "in"/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({
            paths: {
              '/pets': { post: { requestBody: { $ref: '#/components/requestBodies/Loop' } } },
            },
            components: {
              requestBodies: { Loop: { $ref: '#/components/requestBodies/Loop' } },
            },
          }),
        ),
      /Cyclic \$ref/,
    )
    assert.throws(
      () => resolveOpenApiDocument(base({ paths: { '/pets': { post: { requestBody: [] } } } })),
      /requestBody must be an object/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({
            paths: {
              '/pets': { get: { responses: { '200': { $ref: '#/components/responses/Loop' } } } },
            },
            components: { responses: { Loop: { $ref: '#/components/responses/Loop' } } },
          }),
        ),
      /Cyclic \$ref/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(base({ paths: { '/pets': { get: { responses: { '200': [] } } } } })),
      /response must be an object/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({
            paths: {
              '/pets': { get: { parameters: [{ $ref: '#/components/parameters/A/B' }] } },
            },
          }),
        ),
      /Unsupported \$ref/,
    )
    assert.throws(
      () =>
        resolveOpenApiDocument(
          base({
            paths: {
              '/pets': { get: { parameters: [{ $ref: '#/components/parameters/%' }] } },
            },
          }),
        ),
      /Unsupported \$ref/,
    )
  })
})
