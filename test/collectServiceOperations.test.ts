import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { collectServiceOperations } from '../src/generate/services/collectServiceOperations.ts'
import type {
  OpenApiDocument,
  OpenApiOperation,
  OpenApiPathItem,
} from '../src/models/OpenApiDocument.ts'

function operation(extra: Partial<OpenApiOperation> = {}): OpenApiOperation {
  return {
    responses: { '204': { description: 'empty' } },
    ...extra,
  }
}

function document(
  paths: NonNullable<OpenApiDocument['paths']>,
  components?: OpenApiDocument['components'],
): OpenApiDocument {
  return {
    openapi: '3.0.3',
    info: { title: 'Example', version: '1.0.0' },
    paths,
    components,
  }
}

describe('collectServiceOperations', () => {
  it('names a service from a tag or the first path segment', () => {
    const operations = collectServiceOperations(
      document({
        '/order-items': { get: operation({ tags: ['order-items'] }) },
        '/{tenant}/ping': {
          get: operation({
            parameters: [
              { name: 'tenant', in: 'path', required: true, schema: { type: 'string' } },
            ],
          }),
        },
        '/---/health': { get: operation() },
        '/': { get: operation() },
      }),
    )

    assert.deepEqual(
      operations.map((entry) => entry.domain),
      ['OrderItems', 'Tenant', 'Default', 'Default'],
    )
  })

  it('stops when a tag or path segment is not a class name', () => {
    assert.throws(
      () => collectServiceOperations(document({ '/pets': { get: operation({ tags: ['---'] }) } })),
      /Service name from tag "---" is not a TypeScript class name\./,
    )
    assert.throws(
      () =>
        collectServiceOperations(document({ '/pets': { get: operation({ tags: ['123abc'] }) } })),
      /Service name from tag "123abc" is not a TypeScript class name \("123abc"\)/,
    )
    assert.throws(
      () => collectServiceOperations(document({ '/123abc/items': { get: operation() } })),
      /Service name from path "\/123abc\/items" is not a TypeScript class name \("123abc"\)/,
    )
  })

  it('renames an operationId that would override a service member', () => {
    const widgets: OpenApiPathItem = {
      get: operation({ operationId: 'fetch' }),
      put: operation({ operationId: 'config' }),
      post: operation({ operationId: 'constructor' }),
      delete: operation({ operationId: 'createFetch' }),
      patch: operation({ operationId: 'rebindFetch' }),
    }
    const operations = collectServiceOperations(
      document({
        '/widgets': widgets,
        '/widgets/{widgetId}': {
          get: operation({
            operationId: 'get-widget',
            parameters: [
              { name: 'widgetId', in: 'path', required: true, schema: { type: 'string' } },
            ],
          }),
        },
        '/health': { get: operation({ operationId: 'getHealth', tags: ['Health'] }) },
      }),
    )

    assert.deepEqual(
      operations.map((entry) => `${entry.method} ${entry.path} ${entry.methodName}`),
      [
        'get /widgets getWidgets',
        'put /widgets putWidgets',
        'post /widgets postWidgets',
        'delete /widgets deleteWidgets',
        'patch /widgets patchWidgets',
        'get /widgets/{widgetId} getWidgetsByWidgetId',
        'get /health getHealth',
      ],
    )
  })

  it('requires every path template parameter to be declared', () => {
    const operations = collectServiceOperations(
      document({
        '/pets/{petId}': {
          parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }],
          get: operation(),
        },
      }),
    )
    assert.equal(operations[0]?.pathParams[0]?.name, 'petId')

    assert.throws(
      () => collectServiceOperations(document({ '/pets/{petId}': { get: operation() } })),
      /Path parameter "petId" in "\/pets\/\{petId\}" is not declared/,
    )
    assert.throws(
      () =>
        collectServiceOperations(
          document({
            '/pets/{petId}': {
              get: operation({
                parameters: [{ name: 'petId', in: 'query', schema: { type: 'string' } }],
              }),
            },
          }),
        ),
      /Path parameter "petId" in "\/pets\/\{petId\}" is not declared/,
    )
  })

  it('stops when a query parameter is an object', () => {
    assert.throws(
      () =>
        collectServiceOperations(
          document({
            '/pets': {
              get: operation({
                parameters: [
                  {
                    name: 'filter',
                    in: 'query',
                    schema: { type: 'object', properties: { name: { type: 'string' } } },
                  },
                ],
              }),
            },
          }),
        ),
      /Unsupported query parameter "filter": object schemas are not supported/,
    )
  })
})
