import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

import { runGenerate } from '../src/cli/runGenerate.ts'

const specPath = fileURLToPath(new URL('./fixtures/edge-cases.openapi.json', import.meta.url))
const tscPath = fileURLToPath(new URL('../node_modules/typescript/lib/tsc.js', import.meta.url))
const execFileAsync = promisify(execFile)

type FetchCall = { url: string; init: RequestInit }

type Widget = { id?: number; name: string }

type GeneratedClient = {
  widget: {
    getWidget: (
      widgetId: string,
      query: {
        'dry-run'?: boolean
        status?: 'alpha' | 'beta'
        limit: number
        include?: boolean
        tags?: string[]
        ids?: number[]
        q?: string | null
        raw?: unknown
      },
    ) => Promise<Widget>
    createWidget: (body: Widget) => Promise<Widget | void>
    replaceWidget: (widgetId: string, body: Widget) => Promise<Widget>
    uploadWidget: (widgetId: string, body: Blob, query?: { note?: string }) => Promise<Widget>
    patchWidget: (widgetId: string, body: string) => Promise<string>
    downloadWidget: (widgetId: string) => Promise<Blob>
    searchWidgets: (query?: { page?: number }) => Promise<unknown>
    createProblem: (body: { title: string }) => Promise<{ title: string }>
    createTypedProblem: (body: { title: string }) => Promise<{ title: string }>
    listByRange: () => Promise<Widget>
    getFallback: () => Promise<Widget>
    deleteWidget: (widgetId: string) => Promise<void>
    listWidgets: () => Promise<void>
    listWidgets2: () => Promise<void>
    listWidgets3: () => Promise<void>
    getCopiesById: (id: string) => Promise<void>
  }
  orderItems: {
    getOrderItem: (sku: string) => Promise<{ name: string }>
  }
  catalog: {
    getCatalogItem: (itemId: string, query: { locale: 'en' | 'pl' }) => Promise<{ name: string }>
  }
  billing: {
    createInvoice: (body: { name: string }) => Promise<{ name: string }>
  }
  health: {
    getHealth: () => Promise<{ status: 'ok' | 'down' }>
  }
  default: {
    get: () => Promise<void>
  }
  tenant: {
    getByTenantPing: (tenant: string) => Promise<void>
  }
}

describe('OpenAPI edge cases', () => {
  it('generates a client that typechecks and calls the awkward operations', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-edges-'))
    const outDir = path.join(parent, 'generated')
    const original = globalThis.fetch
    try {
      await runGenerate({ input: specPath, outDir })

      const widget = await readFile(path.join(outDir, 'services/Widget.ts'), 'utf8')
      const health = await readFile(path.join(outDir, 'services/Health.ts'), 'utf8')
      const healthType = await readFile(path.join(outDir, 'types/Health.ts'), 'utf8')
      const orderItems = await readFile(path.join(outDir, 'services/OrderItems.ts'), 'utf8')
      const catalog = await readFile(path.join(outDir, 'services/Catalog.ts'), 'utf8')
      const billing = await readFile(path.join(outDir, 'services/Billing.ts'), 'utf8')
      const root = await readFile(path.join(outDir, 'services/Default.ts'), 'utf8')
      const tenant = await readFile(path.join(outDir, 'services/Tenant.ts'), 'utf8')
      const scoreBag = await readFile(path.join(outDir, 'types/ScoreBag.ts'), 'utf8')
      const emptyClosed = await readFile(path.join(outDir, 'types/EmptyClosed.ts'), 'utf8')
      const widgetType = await readFile(path.join(outDir, 'types/Widget.ts'), 'utf8')
      const shape = await readFile(path.join(outDir, 'types/Shape.ts'), 'utf8')
      const choice = await readFile(path.join(outDir, 'types/Choice.ts'), 'utf8')
      const node = await readFile(path.join(outDir, 'types/Node.ts'), 'utf8')
      const withDefault = await readFile(path.join(outDir, 'types/WithDefault.ts'), 'utf8')
      const widgetStatus = await readFile(path.join(outDir, 'types/WidgetStatus3.ts'), 'utf8')
      const index = await readFile(path.join(outDir, 'index.ts'), 'utf8')

      assert.match(widget, /import type \{[^}]*Widget as WidgetType/)
      assert.match(
        widget,
        /getWidget\(widgetId: string, query: \{ "dry-run"\?: boolean; status\?: Label; limit: number; include\?: boolean; tags\?: string\[\]; ids\?: IdList; q\?: string \| null; raw\?: string \| number \| boolean \| null \}\): Promise<WidgetType>/,
      )
      assert.match(widget, /commaSeparatedQuery: \["ids"\]/)
      assert.match(widget, /createWidget\(body: WidgetType\): Promise<WidgetType \| void>/)
      assert.doesNotMatch(widget, /contentType: 'application\/json'/)
      assert.match(widget, /contentType: 'application\/problem\+json'/)
      assert.match(widget, /contentType: 'text\/csv'/)
      assert.match(widget, /contentType: 'application\/octet-stream'/)
      assert.match(
        widget,
        /uploadWidget\(widgetId: string, body: Blob, query\?: \{ note\?: string \}\)/,
      )
      assert.match(widget, /patchWidget\(widgetId: string, body: string\): Promise<string>/)
      assert.match(widget, /downloadWidget\(widgetId: string\): Promise<Blob>/)
      assert.match(widget, /searchWidgets\(query\?: \{ page\?: number \}\): Promise<unknown>/)
      assert.match(widget, /createTypedProblem\(body: Problem\): Promise<Problem>/)
      assert.match(widget, /listByRange\(\): Promise<WidgetType>/)
      assert.match(widget, /getFallback\(\): Promise<WidgetType>/)
      assert.match(widget, /deleteWidget\(widgetId: string\): Promise<void>/)
      assert.match(widget, /listWidgets2\(\): Promise<void>/)
      assert.match(widget, /listWidgets3\(\): Promise<void>/)
      assert.match(widget, /getCopiesById\(id: string\): Promise<void>/)
      assert.match(widget, /Fetch \* \/ a widget now/)
      assert.match(widget, /Third \* \/ note/)
      assert.doesNotMatch(widget, /options\(/)
      assert.doesNotMatch(widget, /head\(/)
      assert.doesNotMatch(widget, /Authorization/)
      assert.doesNotMatch(widget, /session/)

      assert.match(health, /import type \{ Health as HealthType \}/)
      assert.match(health, /getHealth\(\): Promise<HealthType>/)
      assert.match(healthType, /status: HealthStatus/)
      assert.match(orderItems, /getOrderItem\(sku: string\): Promise<Named>/)
      assert.match(
        catalog,
        /getCatalogItem\(itemId: string, query: \{ locale: ParamLocale \}\): Promise<Named>/,
      )
      assert.match(billing, /createInvoice\(body: Named\): Promise<Named>/)
      assert.doesNotMatch(await listFiles(path.join(outDir, 'services')), /Legacy/)
      assert.match(root, /export class Default/)
      assert.match(root, /get\(\): Promise<void>/)
      assert.match(tenant, /getByTenantPing\(tenant: string\): Promise<void>/)

      assert.match(scoreBag, /id: number/)
      assert.match(scoreBag, /name: string/)
      assert.match(scoreBag, /\[key: string\]: string \| number/)
      assert.doesNotMatch(scoreBag, /undefined/)
      assert.match(emptyClosed, /export type EmptyClosed = Record<string, never>/)
      assert.match(widgetType, /count: number/)
      assert.match(widgetType, /notes\?: string \| null/)
      assert.match(widgetType, /"content-type"\?: string/)
      assert.match(widgetType, /pair\?: \[string, number\]/)
      assert.match(widgetType, /kind\?: Label/)
      assert.match(widgetType, /status\?: WidgetStatus3/)
      assert.ok(shape.includes('Named & {\n  extra: string\n  ghost: unknown\n}'))
      assert.ok(choice.includes('(Named | Widget) & {\n  kind: string\n}'))
      assert.match(node, /child\?: Node/)
      assert.match(withDefault, /mode: string/)
      assert.match(widgetStatus, /export type WidgetStatus3 = "open" \| "closed"/)

      await runGenerate({ input: specPath, outDir })
      assert.equal(await readFile(path.join(outDir, 'index.ts'), 'utf8'), index)
      assert.equal(await readFile(path.join(outDir, 'services/Widget.ts'), 'utf8'), widget)

      await writeFile(path.join(parent, 'package.json'), '{ "type": "module" }\n')
      await typecheck(outDir)

      const calls: FetchCall[] = []
      let widgetPosts = 0
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init: init ?? {} })
        const url = new URL(String(input))
        const method = (init?.method ?? 'GET').toUpperCase()
        if (url.pathname.includes('/missing')) {
          return jsonResponse({ error: 'missing' }, 404)
        }
        if (method === 'DELETE') {
          return new Response(null, { status: 204 })
        }
        if (url.pathname === '/widgets' && method === 'POST') {
          widgetPosts += 1
          if (widgetPosts === 1) return jsonResponse({ id: 1, name: 'Nori' })
          return new Response(null, { status: 204 })
        }
        if (url.pathname.endsWith('/download')) {
          return new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'application/octet-stream' },
          })
        }
        if (method === 'PATCH') {
          return new Response('a,b', { status: 200, headers: { 'content-type': 'text/plain' } })
        }
        if (url.pathname === '/widgets/search') return jsonResponse({ total: 2 })
        if (url.pathname === '/widgets/problem' || url.pathname === '/widgets/typed-problem') {
          return jsonResponse({ title: 'nope' })
        }
        if (url.pathname === '/widgets/range' || url.pathname === '/widgets/fallback') {
          return jsonResponse({ id: 4, name: 'Range' })
        }
        if (url.pathname === '/health') return jsonResponse({ status: 'ok' })
        if (url.pathname === '/invoices') return jsonResponse({ name: 'Acme' })
        if (url.pathname.startsWith('/catalog/')) return jsonResponse({ name: 'Bolt' })
        if (url.pathname.startsWith('/order-items/')) return jsonResponse({ name: 'Sku' })
        if (url.pathname === '/' || url.pathname.endsWith('/ping')) {
          return new Response(null, { status: 204 })
        }
        return jsonResponse({ id: 3, name: 'Nori' })
      }) as typeof fetch

      const loaded = (await import(pathToFileURL(path.join(outDir, 'index.ts')).href)) as {
        ApiClient: new (config: { baseUrl: string }) => GeneratedClient
        ApiError: new (...args: unknown[]) => Error & { status: number; body: unknown }
      }
      const api = new loaded.ApiClient({ baseUrl: 'https://api.example.com' })

      const found = await api.widget.getWidget('a/b c', {
        limit: 0,
        include: false,
        tags: ['x', 'y'],
        ids: [1, 2],
        q: null,
        status: 'alpha',
        'dry-run': true,
      })
      assert.equal(found.name, 'Nori')
      const foundUrl = new URL(calls[0]!.url)
      assert.equal(foundUrl.pathname, '/widgets/a%2Fb%20c')
      assert.equal(foundUrl.searchParams.get('limit'), '0')
      assert.equal(foundUrl.searchParams.get('include'), 'false')
      assert.equal(foundUrl.searchParams.get('dry-run'), 'true')
      assert.equal(foundUrl.searchParams.get('status'), 'alpha')
      assert.deepEqual(foundUrl.searchParams.getAll('tags'), ['x', 'y'])
      assert.equal(foundUrl.searchParams.get('ids'), '1,2')
      assert.equal(foundUrl.searchParams.get('q'), null)
      assert.equal(calls[0]!.init.method, 'GET')
      assert.equal(header(calls[0]!, 'content-type'), null)

      const created = await api.widget.createWidget({ id: 1, name: 'Nori' })
      assert.equal(created?.id, 1)
      assert.equal(calls[1]!.init.method, 'POST')
      assert.equal(calls[1]!.init.body, '{"id":1,"name":"Nori"}')
      assert.equal(header(calls[1]!, 'content-type'), 'application/json')

      const empty = await api.widget.createWidget({ id: 1, name: 'Nori' })
      assert.equal(empty, undefined)
      assert.equal(calls[2]!.init.method, 'POST')

      const blob = new Blob(['img'])
      const uploaded = await api.widget.uploadWidget('10', blob, { note: 'cover' })
      assert.equal(uploaded.name, 'Nori')
      const uploadUrl = new URL(calls[3]!.url)
      assert.equal(uploadUrl.pathname, '/widgets/10/file')
      assert.equal(uploadUrl.searchParams.get('note'), 'cover')
      assert.equal(calls[3]!.init.body, blob)
      assert.equal(header(calls[3]!, 'content-type'), 'application/octet-stream')

      const csv = await api.widget.patchWidget('10', 'a,b')
      assert.equal(csv, 'a,b')
      assert.equal(calls[4]!.init.body, 'a,b')
      assert.equal(header(calls[4]!, 'content-type'), 'text/csv')

      const downloaded = await api.widget.downloadWidget('10')
      assert.equal(downloaded.size, 3)
      assert.equal(header(calls[5]!, 'content-type'), null)

      const searched = await api.widget.searchWidgets({ page: 0 })
      assert.deepEqual(searched, { total: 2 })
      assert.equal(new URL(calls[6]!.url).searchParams.get('page'), '0')

      const problem = await api.widget.createProblem({ title: 'nope' })
      assert.equal(problem.title, 'nope')
      assert.equal(header(calls[7]!, 'content-type'), 'application/problem+json')

      const typed = await api.widget.createTypedProblem({ title: 'nope' })
      assert.equal(typed.title, 'nope')
      assert.equal(header(calls[8]!, 'content-type'), 'application/problem+json')

      const ranged = await api.widget.listByRange()
      assert.equal(ranged.name, 'Range')
      const fallback = await api.widget.getFallback()
      assert.equal(fallback.id, 4)
      await api.widget.deleteWidget('10')
      assert.equal(calls[11]!.init.method, 'DELETE')
      assert.equal(new URL(calls[11]!.url).pathname, '/widgets/10')

      const status = await api.health.getHealth()
      assert.equal(status.status, 'ok')
      const invoice = await api.billing.createInvoice({ name: 'Acme' })
      assert.equal(invoice.name, 'Acme')
      const item = await api.catalog.getCatalogItem('item 1', { locale: 'pl' })
      assert.equal(item.name, 'Bolt')
      assert.equal(new URL(calls[14]!.url).pathname, '/catalog/item%201')
      assert.equal(new URL(calls[14]!.url).searchParams.get('locale'), 'pl')
      const sku = await api.orderItems.getOrderItem('sku/1')
      assert.equal(sku.name, 'Sku')
      assert.equal(new URL(calls[15]!.url).pathname, '/order-items/sku%2F1')
      await api.default.get()
      assert.equal(new URL(calls[16]!.url).pathname, '/')
      await api.tenant.getByTenantPing('acme')
      assert.equal(new URL(calls[17]!.url).pathname, '/acme/ping')

      await assert.rejects(
        () => api.widget.getWidget('missing', { limit: 1 }),
        (error: unknown) => {
          assert.ok(error instanceof loaded.ApiError)
          assert.equal(error.status, 404)
          assert.equal(error.message, 'missing')
          return true
        },
      )
    } finally {
      globalThis.fetch = original
      await rm(parent, { recursive: true, force: true })
    }
  })
})

async function listFiles(directory: string): Promise<string> {
  const { readdir } = await import('node:fs/promises')
  const names = await readdir(directory)
  return names.join('\n')
}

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function header(call: FetchCall, name: string): string | null {
  return new Headers(call.init.headers).get(name)
}
