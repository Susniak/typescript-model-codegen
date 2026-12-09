import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'

import { loadOpenApiSpec } from '../src/load/loadOpenApiSpec.ts'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('loadOpenApiSpec', () => {
  it('reads a local JSON file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'codegen-spec-'))
    const filePath = path.join(dir, 'openapi.json')
    try {
      await writeFile(filePath, '{"openapi":"3.0.3"}\n')
      assert.equal(await loadOpenApiSpec(filePath), '{"openapi":"3.0.3"}\n')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('rejects file URLs without calling fetch', async () => {
    let called = false
    globalThis.fetch = async () => {
      called = true
      throw new Error('fetch should not run')
    }
    await assert.rejects(() => loadOpenApiSpec('file:///etc/passwd'), /Unsupported OpenAPI input/)
    assert.equal(called, false)
  })

  it('rejects credentials embedded in the URL', async () => {
    globalThis.fetch = async () => {
      throw new Error('fetch should not run')
    }
    await assert.rejects(
      () => loadOpenApiSpec('https://user:secret@example.com/openapi.json'),
      /credentials/,
    )
  })

  it('follows an http redirect and returns the body', async () => {
    const seen: string[] = []
    globalThis.fetch = async (input) => {
      const href = input instanceof URL ? input.href : String(input)
      seen.push(href)
      if (href.startsWith('https://example.com/start')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://example.com/openapi.json' },
        })
      }
      return new Response('{"openapi":"3.0.3"}', { status: 200 })
    }

    assert.equal(await loadOpenApiSpec('https://example.com/start'), '{"openapi":"3.0.3"}')
    assert.deepEqual(seen, ['https://example.com/start', 'https://example.com/openapi.json'])
  })

  it('rejects a redirect that leaves http(s)', async () => {
    globalThis.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'file:///etc/passwd' },
      })

    await assert.rejects(() => loadOpenApiSpec('https://example.com/openapi.json'), /http or https/)
  })

  it('stops on too many redirects, a missing location, and a failed response', async () => {
    globalThis.fetch = async () =>
      new Response(null, { status: 302, headers: { location: 'https://example.com/next' } })
    await assert.rejects(() => loadOpenApiSpec('https://example.com/start'), /Too many redirects/)

    globalThis.fetch = async () => new Response(null, { status: 302 })
    await assert.rejects(
      () => loadOpenApiSpec('https://example.com/start'),
      /has no Location header/,
    )

    globalThis.fetch = async () => new Response('nope', { status: 500 })
    await assert.rejects(
      () => loadOpenApiSpec('https://example.com/openapi.json'),
      /Failed to fetch OpenAPI spec/,
    )
  })

  it('rejects an invalid URL and a body that is too large', async () => {
    globalThis.fetch = async () => {
      throw new Error('fetch should not run')
    }
    await assert.rejects(() => loadOpenApiSpec('https://['), /Invalid OpenAPI URL/)

    globalThis.fetch = async () =>
      new Response('{}', {
        status: 200,
        headers: { 'content-length': String(20 * 1024 * 1024 + 1) },
      })
    await assert.rejects(() => loadOpenApiSpec('https://example.com/openapi.json'), /exceeds/)

    globalThis.fetch = async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: undefined,
        text: async () => 'x'.repeat(20 * 1024 * 1024 + 1),
      }) as Response
    await assert.rejects(() => loadOpenApiSpec('https://example.com/openapi.json'), /exceeds/)

    let reads = 0
    globalThis.fetch = async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: {
          getReader: () => ({
            read: async () => {
              reads += 1
              if (reads === 1) return { done: false, value: undefined }
              if (reads === 2) return { done: false, value: new Uint8Array(20 * 1024 * 1024 + 1) }
              return { done: true, value: undefined }
            },
            cancel: async () => undefined,
          }),
        },
      }) as Response
    await assert.rejects(() => loadOpenApiSpec('https://example.com/openapi.json'), /exceeds/)
  })
})
