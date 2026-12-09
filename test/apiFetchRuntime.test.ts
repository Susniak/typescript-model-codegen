import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'

import { runGenerate } from '../src/cli/runGenerate.ts'

const spec = {
  openapi: '3.0.3',
  info: { title: 'Example', version: '1.0.0' },
  paths: {
    '/notes': {
      get: {
        operationId: 'listNotes',
        tags: ['Notes'],
        responses: { '204': { description: 'empty' } },
      },
    },
  },
}

type FetchCall = { url: string; init: RequestInit }

describe('generated ApiFetch', () => {
  it('repeats array query keys and sends text and binary bodies as themselves', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-fetch-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const calls: FetchCall[] = []
    const original = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} })
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }) as typeof fetch

    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })
      const loaded = await import(pathToFileURL(path.join(outDir, 'helpers/ApiFetch.ts')).href)
      const api = new loaded.ApiFetch({ baseUrl: 'https://api.example.com' })

      await api.request({
        method: 'GET',
        path: '/pets',
        query: {
          tags: ['a', null, 'b'],
          ids: [1, 2, 3],
          limit: 0,
          flag: false,
          skip: null,
          empty: [],
        },
        commaSeparatedQuery: ['ids'],
      })

      assert.equal(calls[0]!.init.credentials, 'include')
      const listed = new URL(calls[0]!.url)
      assert.equal(header(calls[0]!, 'content-type'), null)
      assert.deepEqual(listed.searchParams.getAll('tags'), ['a', 'b'])
      assert.equal(listed.searchParams.get('ids'), '1,2,3')
      assert.equal(listed.searchParams.get('limit'), '0')
      assert.equal(listed.searchParams.get('flag'), 'false')
      assert.equal(listed.searchParams.has('skip'), false)
      assert.equal(listed.searchParams.has('empty'), false)
      assert.equal(listed.search, '?tags=a&tags=b&ids=1%2C2%2C3&limit=0&flag=false')

      await api.request({
        method: 'POST',
        path: '/notes',
        body: 'hello',
        contentType: 'text/plain',
      })
      assert.equal(calls[1]!.init.body, 'hello')
      assert.equal(header(calls[1]!, 'content-type'), 'text/plain')

      const blob = new Blob(['xyz'])
      await api.request({
        method: 'PUT',
        path: '/files',
        body: blob,
        contentType: 'application/octet-stream',
      })
      assert.equal(calls[2]!.init.body, blob)
      assert.equal(header(calls[2]!, 'content-type'), 'application/octet-stream')

      await api.request({ method: 'POST', path: '/pets', body: { name: 'Nori' } })
      assert.equal(calls[3]!.init.body, '{"name":"Nori"}')
      assert.equal(header(calls[3]!, 'content-type'), 'application/json')

      await api.request({ method: 'POST', path: '/echo', body: 'hello' })
      assert.equal(calls[4]!.init.body, '"hello"')

      const custom = new loaded.ApiFetch({
        baseUrl: 'https://api.example.com',
        headers: { 'Content-Type': 'application/custom' },
      })
      await custom.request({
        method: 'POST',
        path: '/notes',
        body: 'hello',
        contentType: 'text/plain',
      })
      assert.equal(calls[5]!.init.body, 'hello')
      assert.equal(header(calls[5]!, 'content-type'), 'application/custom')

      await assert.rejects(
        () =>
          api.request({
            method: 'POST',
            path: '/notes',
            body: 1,
            contentType: 'text/plain',
          }),
        /Expected a string body for text\/plain/,
      )
      await assert.rejects(
        () =>
          api.request({
            method: 'PUT',
            path: '/files',
            body: 'xyz',
            contentType: 'application/octet-stream',
          }),
        /Expected a Blob body for application\/octet-stream/,
      )

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/plain')) {
          return new Response('hello', { status: 200, headers: { 'content-type': 'text/plain' } })
        }
        if (url.endsWith('/problem')) {
          return new Response(JSON.stringify({ title: 'nope' }), {
            status: 200,
            headers: { 'content-type': 'application/problem+json' },
          })
        }
        return new Response(null, { status: 204 })
      }) as typeof fetch

      assert.equal(
        await api.request({ method: 'GET', path: '/plain', responseEncodings: ['text'] }),
        'hello',
      )
      assert.deepEqual(
        await api.request({ method: 'GET', path: '/problem', responseEncodings: ['json'] }),
        { title: 'nope' },
      )
      assert.equal(
        await api.request({ method: 'GET', path: '/empty', responseEncodings: ['empty'] }),
        undefined,
      )
      await assert.rejects(
        () => api.request({ method: 'GET', path: '/plain', responseEncodings: ['json'] }),
        /Expected JSON from API \(\/plain\), received text\/plain/,
      )
    } finally {
      globalThis.fetch = original
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('throws ApiError with the response status, headers, and body', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-fetch-error-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const queue: Response[] = [
      jsonResponse(409, { error: 'taken', id: 1 }, { 'retry-after': '2' }),
      jsonResponse(422, { message: 'no' }),
      jsonResponse(400, { error: '' }),
      new Response('nope', { status: 500, headers: { 'content-type': 'text/plain' } }),
      new Response(null, { status: 404 }),
      new Response('hi', { status: 200, headers: { 'content-type': 'text/plain' } }),
      new Response('not-json', { status: 200, headers: { 'content-type': 'application/json' } }),
    ]
    const original = globalThis.fetch
    globalThis.fetch = (async () => {
      const next = queue.shift()
      if (next === undefined) {
        throw new TypeError('offline')
      }
      return next
    }) as typeof fetch

    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })
      const loaded = await import(pathToFileURL(path.join(outDir, 'index.ts')).href)
      const api = new loaded.ApiFetch({ baseUrl: 'https://api.example.com' })

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 409)
          assert.equal(failed.message, 'taken')
          assert.equal(failed.headers.get('retry-after'), '2')
          assert.deepEqual(failed.body, { error: 'taken', id: 1 })
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 422)
          assert.equal(failed.message, 'Request failed (422)')
          assert.deepEqual(failed.body, { message: 'no' })
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 400)
          assert.equal(failed.message, 'Request failed (400)')
          assert.deepEqual(failed.body, { error: '' })
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 500)
          assert.equal(failed.message, 'Request failed (500)')
          assert.equal(failed.body, 'nope')
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 404)
          assert.equal(failed.message, 'Request failed (404)')
          assert.equal(failed.body, undefined)
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 200)
          assert.equal(failed.body, 'hi')
          assert.match(
            failed.message,
            /Expected JSON or an empty body from API \(\/pets\), received text\/plain/,
          )
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          const failed = asApiError(error, loaded.ApiError)
          assert.equal(failed.status, 200)
          assert.equal(failed.body, 'not-json')
          assert.match(failed.message, /received invalid JSON/)
          return true
        },
      )

      await assert.rejects(
        () => api.request({ method: 'GET', path: '/pets' }),
        (error: unknown) => {
          assert.ok(error instanceof TypeError)
          assert.equal(error instanceof loaded.ApiError, false)
          return true
        },
      )

      queue.push(jsonResponse(503, { error: 'unavailable' }), jsonResponse(200, { ok: true }))
      class RetryFetch extends loaded.ApiFetch {
        override async request(input: { method: 'GET'; path: string }) {
          try {
            return await super.request(input)
          } catch (error) {
            if (error instanceof loaded.ApiError && error.status === 503) {
              return super.request(input)
            }
            throw error
          }
        }
      }
      const retrying = new RetryFetch({ baseUrl: 'https://api.example.com' })
      assert.deepEqual(await retrying.request({ method: 'GET', path: '/pets' }), { ok: true })
    } finally {
      globalThis.fetch = original
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('sends credentials and uses the fetch from config, including after setConfig', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-fetch-config-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const calls: FetchCall[] = []
    const customFetch: typeof fetch = async (resource, init) => {
      calls.push({ url: String(resource), init: init ?? {} })
      return new Response(null, { status: 204 })
    }
    const original = globalThis.fetch
    globalThis.fetch = (async () => {
      throw new Error('global fetch should not run')
    }) as typeof fetch

    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })
      const loaded = await import(pathToFileURL(path.join(outDir, 'index.ts')).href)
      const api = new loaded.ApiClient({
        baseUrl: 'https://api.example.com',
        credentials: 'omit',
        fetch: customFetch,
      })

      assert.equal(await api.notes.listNotes(), undefined)
      assert.equal(calls[0]!.init.credentials, 'omit')
      assert.equal(calls[0]!.init.method, 'GET')

      api.setConfig((previous) => ({
        ...previous,
        credentials: 'same-origin',
      }))
      assert.equal(await api.notes.listNotes(), undefined)
      assert.equal(calls[1]!.init.credentials, 'same-origin')
      assert.equal(calls.length, 2)
    } finally {
      globalThis.fetch = original
      await rm(parent, { recursive: true, force: true })
    }
  })
})

type ApiErrorLike = Error & {
  status: number
  headers: Headers
  body: unknown
}

function asApiError(error: unknown, ctor: new (...args: never[]) => Error): ApiErrorLike {
  assert.ok(error instanceof ctor)
  return error as ApiErrorLike
}

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

function header(call: FetchCall, name: string): string | null {
  return new Headers(call.init.headers).get(name)
}
