import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

import { runGenerate } from '../src/cli/runGenerate.ts'

const execFileAsync = promisify(execFile)
const tscPath = fileURLToPath(new URL('../node_modules/typescript/lib/tsc.js', import.meta.url))

/**
 * A pet image upload: one file, text and scalar fields, a repeated list,
 * a comma-separated list, more files, and a JSON part. The same document
 * still has a JSON create call.
 */
const spec = {
  openapi: '3.0.3',
  info: { title: 'Pets', version: '1.0.0' },
  paths: {
    '/pets': {
      post: {
        operationId: 'createPet',
        tags: ['Pets'],
        requestBody: {
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Pet' } },
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { extra: { type: 'string' } },
              },
            },
          },
        },
        responses: { '204': { description: 'empty' } },
      },
    },
    '/pets/{petId}/images': {
      post: {
        operationId: 'uploadImage',
        tags: ['Pets'],
        parameters: [
          {
            name: 'petId',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file', 'name'],
                properties: {
                  file: { type: 'string', format: 'binary' },
                  name: { type: 'string' },
                  count: { type: 'integer' },
                  active: { type: 'boolean' },
                  tags: { type: 'array', items: { type: 'string' } },
                  ids: { type: 'array', items: { type: 'integer' } },
                  photos: { type: 'array', items: { type: 'string', format: 'binary' } },
                  meta: { $ref: '#/components/schemas/Meta' },
                  skip: { type: 'string', nullable: true },
                },
              },
              encoding: {
                ids: { style: 'form', explode: false },
                file: { contentType: 'image/png' },
              },
            },
          },
        },
        responses: { '204': { description: 'empty' } },
      },
    },
  },
  components: {
    schemas: {
      Pet: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' } },
      },
      Meta: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
  },
}

type FetchCall = { url: string; init: RequestInit }

type UploadBody = {
  active?: boolean
  count?: number
  file: Blob
  ids?: number[]
  meta?: { id: string }
  name: string
  photos?: Blob[]
  skip?: string | null
  tags?: string[]
}

type GeneratedClient = {
  pets: {
    createPet: (body: { name: string }) => Promise<void>
    uploadImage: (petId: number, body: UploadBody) => Promise<void>
  }
}

describe('multipart form upload', () => {
  it('typechecks the generated client and sends the form fields', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-multipart-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const calls: FetchCall[] = []
    const original = globalThis.fetch
    globalThis.fetch = (async (request: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(request), init: init ?? {} })
      return new Response(null, { status: 204 })
    }) as typeof fetch

    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })

      const service = await readFile(path.join(outDir, 'services/Pets.ts'), 'utf8')
      assert.match(service, /import type \{ Meta, Pet \} from '\.\.\/types\/index\.js'/)
      assert.match(service, /createPet\(body: Pet\): Promise<void>/)
      assert.doesNotMatch(service.slice(0, service.indexOf('uploadImage(')), /contentType/)
      assert.match(
        service,
        /uploadImage\(petId: number, body: \{ active\?: boolean; count\?: number; file: Blob; ids\?: number\[\]; meta\?: Meta; name: string; photos\?: Blob\[\]; skip\?: string \| null; tags\?: string\[\] \}\): Promise<void>/,
      )
      assert.match(service, /contentType: 'multipart\/form-data'/)
      assert.match(service, /commaSeparatedForm: \["ids"\]/)

      await writeFile(path.join(parent, 'package.json'), '{ "type": "module" }\n')
      await typecheck(outDir)

      const loaded = (await import(pathToFileURL(path.join(outDir, 'index.ts')).href)) as {
        ApiClient: new (config: {
          baseUrl: string
          headers?: Record<string, string>
        }) => GeneratedClient
      }
      const api = new loaded.ApiClient({ baseUrl: 'https://api.example.com' })
      const file = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' })
      const extra = new File([new Uint8Array([4])], 'b.png', { type: 'image/png' })

      await api.pets.createPet({ name: 'Nori' })
      assert.equal(calls[0]!.init.method, 'POST')
      assert.equal(calls[0]!.init.body, '{"name":"Nori"}')
      assert.equal(header(calls[0]!, 'content-type'), 'application/json')
      assert.equal(new URL(calls[0]!.url).pathname, '/pets')

      await api.pets.uploadImage(10, {
        file,
        name: 'Nori',
        count: 0,
        active: false,
        tags: ['a', 'b'],
        ids: [1, 2],
        photos: [file, extra],
        meta: { id: 'p1' },
        skip: null,
      })

      assert.equal(calls[1]!.init.method, 'POST')
      assert.equal(header(calls[1]!, 'content-type'), null)
      assert.equal(calls[1]!.init.credentials, 'include')
      assert.equal(new URL(calls[1]!.url).pathname, '/pets/10/images')
      const form = calls[1]!.init.body
      assert.ok(form instanceof FormData)
      assert.deepEqual(
        [...form.keys()],
        ['file', 'name', 'count', 'active', 'tags', 'tags', 'ids', 'photos', 'photos', 'meta'],
      )
      const uploaded = form.get('file')
      assert.ok(uploaded instanceof File)
      assert.equal(uploaded.name, 'a.png')
      assert.equal(uploaded.type, 'image/png')
      assert.equal(form.get('name'), 'Nori')
      assert.equal(form.get('count'), '0')
      assert.equal(form.get('active'), 'false')
      assert.deepEqual(form.getAll('tags'), ['a', 'b'])
      assert.equal(form.get('ids'), '1,2')
      assert.equal(form.has('skip'), false)
      const photos = form.getAll('photos')
      assert.equal(photos.length, 2)
      assert.ok(photos[0] instanceof File)
      assert.ok(photos[1] instanceof File)
      assert.equal(photos[0].name, 'a.png')
      assert.equal(photos[1].name, 'b.png')
      const meta = form.get('meta')
      assert.ok(meta instanceof Blob)
      assert.equal(meta.type, 'application/json')
      assert.equal(await meta.text(), '{"id":"p1"}')

      await api.pets.uploadImage(10, { file, name: 'Nori', tags: [], ids: [] })
      const sparse = calls[2]!.init.body
      assert.ok(sparse instanceof FormData)
      assert.equal(sparse.has('tags'), false)
      assert.equal(sparse.has('ids'), false)
      assert.equal(sparse.has('count'), false)
      assert.equal(sparse.get('name'), 'Nori')

      const custom = new loaded.ApiClient({
        baseUrl: 'https://api.example.com',
        headers: { 'Content-Type': 'application/custom' },
      })
      await custom.pets.uploadImage(10, { file, name: 'Nori' })
      assert.ok(calls[3]!.init.body instanceof FormData)
      assert.equal(header(calls[3]!, 'content-type'), 'application/custom')
    } finally {
      globalThis.fetch = original
      await rm(parent, { recursive: true, force: true })
    }
  })
})

async function typecheck(outDir: string): Promise<void> {
  try {
    await execFileAsync(process.execPath, [
      tscPath,
      '--pretty',
      'false',
      '--noEmit',
      '--strict',
      '--noUnusedLocals',
      '--noUnusedParameters',
      '--module',
      'nodenext',
      '--moduleResolution',
      'nodenext',
      '--target',
      'ES2023',
      '--lib',
      'ES2023,DOM',
      '--verbatimModuleSyntax',
      '--moduleDetection',
      'force',
      '--types',
      'node',
      '--skipLibCheck',
      path.join(outDir, 'index.ts'),
    ])
  } catch (error) {
    const failure = error as { message?: string; stdout?: string; stderr?: string }
    const details = [failure.stdout, failure.stderr].filter(Boolean).join('\n')
    assert.fail(details === '' ? (failure.message ?? 'tsc failed') : details)
  }
}

function header(call: FetchCall, name: string): string | null {
  return new Headers(call.init.headers).get(name)
}
