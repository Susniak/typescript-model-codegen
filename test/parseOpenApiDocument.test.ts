import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { parseOpenApiDocument } from '../src/parse/parseOpenApiDocument.ts'

describe('parseOpenApiDocument', () => {
  it('reads a document and drops paths or components that are not objects', () => {
    const document = parseOpenApiDocument(
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Example', version: '1' },
        paths: [],
        components: [],
      }),
    )
    assert.equal(document.info.title, 'Example')
    assert.equal(document.paths, undefined)
    assert.equal(document.components, undefined)
  })

  it('stops when the document is not an OpenAPI object', () => {
    assert.throws(() => parseOpenApiDocument('{'), /not valid JSON/)
    assert.throws(() => parseOpenApiDocument('[]'), /must be a JSON object/)
    assert.throws(() => parseOpenApiDocument('{"info":{}}'), /missing string field "openapi"/)
    assert.throws(
      () => parseOpenApiDocument('{"openapi":"3.0.3","info":[]}'),
      /missing object field "info"/,
    )
    assert.throws(
      () => parseOpenApiDocument('{"openapi":"3.0.3","info":{"title":1,"version":"1"}}'),
      /string "title" and "version"/,
    )
  })
})
