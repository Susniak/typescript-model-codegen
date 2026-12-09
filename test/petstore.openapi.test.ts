import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

import { runGenerate } from '../src/cli/runGenerate.ts'

/**
 * Public Swagger Petstore sample (OpenAPI 3.0.4, spec 1.0.27), snapshotted from
 * https://petstore3.swagger.io/api/v3/openapi.json
 * Apache-2.0, https://github.com/swagger-api/swagger-petstore
 */
const specPath = fileURLToPath(new URL('./fixtures/petstore.openapi.json', import.meta.url))
const tscPath = fileURLToPath(new URL('../node_modules/typescript/lib/tsc.js', import.meta.url))
const execFileAsync = promisify(execFile)

type FetchCall = { url: string; init: RequestInit }

type GeneratedClient = {
  pet: {
    findPetsByStatus: (query: { status: 'available' | 'pending' | 'sold' }) => Promise<unknown[]>
    findPetsByTags: (query: { tags: string[] }) => Promise<unknown[]>
    addPet: (body: { name: string; photoUrls: string[] }) => Promise<{ id?: number; name: string }>
    uploadFile: (
      petId: number,
      body: Blob,
      query?: { additionalMetadata?: string },
    ) => Promise<{ code?: number; message?: string }>
  }
  store: {
    getInventory: () => Promise<Record<string, number>>
  }
}

describe('Swagger Petstore sample', () => {
  it('generates a client that typechecks and calls the petstore operations', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-petstore-'))
    const outDir = path.join(parent, 'generated')
    const original = globalThis.fetch
    try {
      await runGenerate({ input: specPath, outDir })

      const pet = await readFile(path.join(outDir, 'services/Pet.ts'), 'utf8')
      const store = await readFile(path.join(outDir, 'services/Store.ts'), 'utf8')
      const user = await readFile(path.join(outDir, 'services/User.ts'), 'utf8')
      const petStatus = await readFile(path.join(outDir, 'types/PetStatus.ts'), 'utf8')
      const orderStatus = await readFile(path.join(outDir, 'types/OrderStatus.ts'), 'utf8')
      const index = await readFile(path.join(outDir, 'index.ts'), 'utf8')

      assert.match(pet, /import type \{ ApiResponse, Pet as PetType, PetStatus \}/)
      assert.match(pet, /addPet\(body: PetType\): Promise<PetType>/)
      assert.match(pet, /findPetsByStatus\(query: \{ status: PetStatus \}\): Promise<PetType\[\]>/)
      assert.match(pet, /findPetsByTags\(query: \{ tags: string\[\] \}\): Promise<PetType\[\]>/)
      assert.match(
        pet,
        /uploadFile\(petId: number, body: Blob, query\?: \{ additionalMetadata\?: string \}\): Promise<ApiResponse>/,
      )
      assert.match(pet, /contentType: 'application\/octet-stream'/)
      assert.match(store, /getInventory\(\): Promise<Record<string, number>>/)
      assert.match(store, /placeOrder\(body: Order\): Promise<Order>/)
      assert.match(user, /import type \{ User as UserType \}/)
      assert.match(user, /createUser\(body: UserType\): Promise<UserType>/)
      assert.match(user, /createUsersWithListInput\(body: UserType\[\]\): Promise<UserType>/)
      assert.match(petStatus, /export type PetStatus = "available" \| "pending" \| "sold"/)
      assert.match(orderStatus, /export type OrderStatus = "placed" \| "approved" \| "delivered"/)

      await runGenerate({ input: specPath, outDir })
      assert.equal(await readFile(path.join(outDir, 'index.ts'), 'utf8'), index)
      assert.equal(await readFile(path.join(outDir, 'services/Pet.ts'), 'utf8'), pet)

      await writeFile(path.join(parent, 'package.json'), '{ "type": "module" }\n')
      await typecheck(outDir)

      const calls: FetchCall[] = []
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init: init ?? {} })
        const url = String(input)
        if (url.includes('/pet/findByStatus')) {
          return jsonResponse([{ id: 1, name: 'Nori', photoUrls: ['a'], status: 'available' }])
        }
        if (url.includes('/pet/findByTags')) {
          return jsonResponse([{ id: 2, name: 'Kira', photoUrls: ['b'] }])
        }
        if (url.includes('/uploadImage')) {
          return jsonResponse({ code: 200, type: 'unknown', message: 'stored' })
        }
        if (url.includes('/store/inventory')) {
          return jsonResponse({ available: 3, pending: 1 })
        }
        return jsonResponse({ id: 7, name: 'Nori', photoUrls: ['a'] })
      }) as typeof fetch

      const loaded = (await import(pathToFileURL(path.join(outDir, 'index.ts')).href)) as {
        ApiClient: new (config: { baseUrl: string }) => GeneratedClient
      }
      const api = new loaded.ApiClient({ baseUrl: 'https://petstore3.swagger.io/api/v3' })

      const byStatus = await api.pet.findPetsByStatus({ status: 'available' })
      assert.deepEqual(byStatus, [{ id: 1, name: 'Nori', photoUrls: ['a'], status: 'available' }])
      const statusUrl = new URL(calls[0]!.url)
      assert.equal(statusUrl.pathname, '/api/v3/pet/findByStatus')
      assert.equal(statusUrl.searchParams.get('status'), 'available')
      assert.equal(calls[0]!.init.method, 'GET')
      assert.equal(header(calls[0]!, 'content-type'), null)

      const byTags = await api.pet.findPetsByTags({ tags: ['dog', 'cat'] })
      assert.equal(byTags.length, 1)
      const tagsUrl = new URL(calls[1]!.url)
      assert.deepEqual(tagsUrl.searchParams.getAll('tags'), ['dog', 'cat'])

      const created = await api.pet.addPet({ name: 'Nori', photoUrls: ['a'] })
      assert.equal(created.id, 7)
      assert.equal(calls[2]!.init.method, 'POST')
      assert.equal(calls[2]!.init.body, '{"name":"Nori","photoUrls":["a"]}')
      assert.equal(header(calls[2]!, 'content-type'), 'application/json')
      assert.equal(new URL(calls[2]!.url).pathname, '/api/v3/pet')

      const blob = new Blob(['img'])
      const uploaded = await api.pet.uploadFile(10, blob, { additionalMetadata: 'cover' })
      assert.equal(uploaded.message, 'stored')
      const uploadUrl = new URL(calls[3]!.url)
      assert.equal(uploadUrl.pathname, '/api/v3/pet/10/uploadImage')
      assert.equal(uploadUrl.searchParams.get('additionalMetadata'), 'cover')
      assert.equal(calls[3]!.init.body, blob)
      assert.equal(header(calls[3]!, 'content-type'), 'application/octet-stream')

      const inventory = await api.store.getInventory()
      assert.deepEqual(inventory, { available: 3, pending: 1 })
      assert.equal(new URL(calls[4]!.url).pathname, '/api/v3/store/inventory')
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

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function header(call: FetchCall, name: string): string | null {
  return new Headers(call.init.headers).get(name)
}
