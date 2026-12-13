import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { runGenerate } from '../src/cli/runGenerate.ts'

const spec = {
  openapi: '3.0.3',
  info: { title: 'Example', version: '1.0.0' },
  paths: {
    '/notes': {
      get: {
        operationId: 'listNotes',
        tags: ['Notes'],
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Note' },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Note: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  },
}

describe('runGenerate', () => {
  it('writes a client from a local OpenAPI document', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-run-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })

      const index = await readFile(path.join(outDir, 'index.ts'), 'utf8')
      const note = await readFile(path.join(outDir, 'types/Note.ts'), 'utf8')
      assert.match(index, /^\/\*\* Auto-generated — do not edit by hand\. \*\//)
      assert.doesNotMatch(index, /Generated at/)
      assert.match(index, /export \{ ApiClient \}/)
      assert.match(note, /export type Note/)

      await runGenerate({ input, outDir })
      assert.equal(await readFile(path.join(outDir, 'index.ts'), 'utf8'), index)
      assert.equal(await readFile(path.join(outDir, 'types/Note.ts'), 'utf8'), note)
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('resolves component refs, path parameters, and multiple success responses', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-run-refs-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    try {
      await writeFile(
        input,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets/{petId}': {
              parameters: [
                { $ref: '#/components/parameters/PetId' },
                { $ref: '#/components/parameters/Status' },
                {
                  name: 'sort',
                  in: 'query',
                  schema: { type: 'string', enum: ['asc', 'desc'] },
                },
              ],
              get: {
                operationId: 'getPet',
                tags: ['Pets'],
                responses: {
                  '204': { description: 'empty' },
                  '200': { $ref: '#/components/responses/Pet' },
                },
              },
              put: {
                operationId: 'updatePet',
                tags: ['Pets'],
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
                  'application/json': {
                    schema: { $ref: '#/components/schemas/Pet' },
                  },
                },
              },
            },
            responses: {
              Pet: {
                description: 'A pet',
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/Pet' },
                  },
                },
              },
            },
            schemas: {
              Pet: {
                type: 'object',
                properties: { id: { type: 'string' } },
                required: ['id'],
              },
              PetStatus: { type: 'string' },
            },
          },
        }),
      )

      await runGenerate({ input, outDir })

      const service = await readFile(path.join(outDir, 'services/Pets.ts'), 'utf8')
      const sort = await readFile(path.join(outDir, 'types/ParamSort.ts'), 'utf8')
      assert.match(
        service,
        /import type \{ ParamSort, Pet, PetStatus \} from '\.\.\/types\/index\.js'/,
      )
      assert.match(
        service,
        /getPet\(petId: string, query\?: \{ status\?: PetStatus; sort\?: ParamSort \}\): Promise<Pet \| void>/,
      )
      assert.match(
        service,
        /updatePet\(petId: string, body: Pet, query\?: \{ status\?: PetStatus; sort\?: ParamSort \}\): Promise<Pet>/,
      )
      assert.match(service, /responseEncodings: \['json', 'empty'\]/)
      assert.match(service, /responseEncodings: \['json'\]/)
      assert.match(sort, /export type ParamSort = "asc" \| "desc"/)
      assert.doesNotMatch(service, /contentType/)
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('types array query parameters and non-json bodies', async () => {
    const service = await runSpec({
      openapi: '3.0.3',
      info: { title: 'Pets', version: '1.0.0' },
      paths: {
        '/pets': {
          get: {
            operationId: 'listPets',
            tags: ['Pets'],
            parameters: [
              {
                name: 'tags',
                in: 'query',
                schema: { type: 'array', items: { type: 'string' } },
              },
              {
                name: 'ids',
                in: 'query',
                explode: false,
                schema: { type: 'array', items: { type: 'integer' } },
              },
            ],
            responses: { '204': { description: 'empty' } },
          },
        },
        '/labels': {
          get: {
            operationId: 'listLabels',
            tags: ['Pets'],
            parameters: [
              {
                name: 'labels',
                in: 'query',
                schema: { $ref: '#/components/schemas/Labels' },
              },
            ],
            responses: { '204': { description: 'empty' } },
          },
        },
        '/notes': {
          post: {
            operationId: 'createNote',
            tags: ['Pets'],
            requestBody: {
              required: true,
              content: { 'text/plain': { schema: { type: 'string' } } },
            },
            responses: { '204': { description: 'empty' } },
          },
        },
        '/files': {
          put: {
            operationId: 'uploadFile',
            tags: ['Pets'],
            requestBody: {
              required: true,
              content: {
                'application/octet-stream': {
                  schema: { type: 'string', format: 'binary' },
                },
              },
            },
            responses: { '204': { description: 'empty' } },
          },
        },
        '/problems': {
          post: {
            operationId: 'createProblem',
            tags: ['Pets'],
            requestBody: {
              required: true,
              content: {
                'application/problem+json': {
                  schema: { $ref: '#/components/schemas/Problem' },
                },
              },
            },
            responses: { '204': { description: 'empty' } },
          },
        },
      },
      components: {
        schemas: {
          Labels: { type: 'array', items: { type: 'string' } },
          Problem: {
            type: 'object',
            properties: { title: { type: 'string' } },
            required: ['title'],
          },
        },
      },
    })

    assert.match(service, /import type \{ Labels, Problem \} from '\.\.\/types\/index\.js'/)
    const listPets = methodSource(service, 'listPets', 'uploadFile')
    assert.match(
      listPets,
      /listPets\(query\?: \{ tags\?: string\[\]; ids\?: number\[\] \}\): Promise<void>/,
    )
    assert.match(listPets, /query,\n\s+commaSeparatedQuery: \["ids"\],/)
    const listLabels = methodSource(service, 'listLabels', 'listPets')
    assert.match(listLabels, /listLabels\(query\?: \{ labels\?: Labels \}\): Promise<void>/)
    assert.doesNotMatch(listLabels, /commaSeparatedQuery/)
    assert.match(methodSource(service, 'createNote', 'createProblem'), /createNote\(body: string\)/)
    assert.match(methodSource(service, 'createNote', 'createProblem'), /contentType: 'text\/plain'/)
    assert.match(methodSource(service, 'uploadFile', undefined), /uploadFile\(body: Blob\)/)
    assert.match(
      methodSource(service, 'uploadFile', undefined),
      /contentType: 'application\/octet-stream'/,
    )
    assert.match(
      methodSource(service, 'createProblem', 'listLabels'),
      /createProblem\(body: Problem\)/,
    )
    assert.match(
      methodSource(service, 'createProblem', 'listLabels'),
      /contentType: 'application\/problem\+json'/,
    )
  })

  it('stops when an array query parameter cannot be serialized', async () => {
    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets': {
              get: {
                tags: ['Pets'],
                parameters: [
                  {
                    name: 'tags',
                    in: 'query',
                    style: 'spaceDelimited',
                    schema: { type: 'array', items: { type: 'string' } },
                  },
                ],
                responses: { '204': { description: 'empty' } },
              },
            },
          },
        }),
      /Unsupported query parameter style for "tags": spaceDelimited/,
    )

    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets': {
              get: {
                tags: ['Pets'],
                parameters: [
                  {
                    name: 'tags',
                    in: 'query',
                    schema: { type: 'array', items: { type: 'object' } },
                  },
                ],
                responses: { '204': { description: 'empty' } },
              },
            },
          },
        }),
      /Unsupported query parameter "tags": array items must be strings, numbers, or booleans/,
    )
  })

  it('generates a multipart body and keeps a json body when both are declared', async () => {
    const service = await runSpec({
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
        '/uploads': {
          post: {
            operationId: 'uploadPet',
            tags: ['Pets'],
            requestBody: {
              content: {
                'multipart/form-data': {
                  schema: {
                    type: 'object',
                    required: ['file', 'name'],
                    properties: {
                      file: { type: 'string', format: 'binary' },
                      name: { type: 'string' },
                      meta: { $ref: '#/components/schemas/Meta' },
                      ids: { type: 'array', items: { type: 'integer' } },
                    },
                  },
                  encoding: { ids: { explode: false } },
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
    })

    assert.match(service, /import type \{ Meta, Pet \} from '\.\.\/types\/index\.js'/)
    const createPet = methodSource(service, 'createPet', 'uploadPet')
    assert.match(createPet, /createPet\(body: Pet\): Promise<void>/)
    assert.doesNotMatch(createPet, /contentType/)
    const uploadPet = methodSource(service, 'uploadPet', undefined)
    assert.match(
      uploadPet,
      /uploadPet\(body: \{ file: Blob; ids\?: number\[\]; meta\?: Meta; name: string \}\): Promise<void>/,
    )
    assert.match(uploadPet, /contentType: 'multipart\/form-data'/)
    assert.match(uploadPet, /commaSeparatedForm: \["ids"\]/)
  })

  it('stops when a request body is not json, text, octet-stream, or multipart', async () => {
    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets': {
              post: {
                tags: ['Pets'],
                requestBody: {
                  content: { 'application/xml': { schema: { type: 'string' } } },
                },
                responses: { '204': { description: 'empty' } },
              },
            },
          },
        }),
      /Unsupported request body content type: application\/xml/,
    )

    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets': {
              post: {
                tags: ['Pets'],
                requestBody: {
                  content: { 'multipart/form-data': { schema: { type: 'object' } } },
                },
                responses: { '204': { description: 'empty' } },
              },
            },
          },
        }),
      /Unsupported multipart\/form-data body: schema must be an object with properties/,
    )
  })

  it('checks outDir in memory and does not repair a drift', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-run-check-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const notePath = path.join(outDir, 'types/Note.ts')
    try {
      await writeFile(input, JSON.stringify(spec))
      await runGenerate({ input, outDir })
      await writeFile(path.join(outDir, '.gitkeep'), '')
      await runGenerate({ input, outDir }, { check: true })

      const edited = `${await readFile(notePath, 'utf8')}\n// edited\n`
      await writeFile(notePath, edited)
      await assert.rejects(
        () => runGenerate({ input, outDir }, { check: true }),
        /changed types\/Note\.ts/,
      )
      assert.equal(await readFile(notePath, 'utf8'), edited)

      await writeFile(notePath, edited.replace('\n// edited\n', ''))
      await writeFile(path.join(outDir, 'extra.ts'), 'leftover')
      await assert.rejects(() => runGenerate({ input, outDir }, { check: true }), /extra extra\.ts/)
      assert.equal(await readFile(path.join(outDir, 'extra.ts'), 'utf8'), 'leftover')
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('stops when a schema name would write outside outDir', async () => {
    const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-run-escape-'))
    const input = path.join(parent, 'openapi.json')
    const outDir = path.join(parent, 'generated')
    const outside = path.join(parent, 'outside.ts')
    try {
      await writeFile(outside, 'untouched')
      await writeFile(
        input,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Example', version: '1.0.0' },
          components: {
            schemas: {
              '../../outside': { type: 'string' },
            },
          },
        }),
      )

      await assert.rejects(
        () => runGenerate({ input, outDir }),
        /Schema name "\.\.\/\.\.\/outside" is not a TypeScript type name/,
      )
      assert.equal(await readFile(outside, 'utf8'), 'untouched')
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })

  it('quotes a query name that is not an identifier', async () => {
    const service = await runSpec({
      openapi: '3.0.3',
      info: { title: 'Pets', version: '1.0.0' },
      paths: {
        '/pets': {
          get: {
            operationId: 'listPets',
            tags: ['Pets'],
            parameters: [{ name: 'dry-run', in: 'query', schema: { type: 'boolean' } }],
            responses: { '204': { description: 'empty' } },
          },
        },
      },
    })

    assert.match(service, /listPets\(query\?: \{ "dry-run"\?: boolean \}\): Promise<void>/)
    assert.match(service, /responseEncodings: \['empty'\]/)
  })

  it('stops when a path parameter or schema name is not a TypeScript identifier', async () => {
    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets/{dry-run}': {
              get: {
                tags: ['Pets'],
                parameters: [
                  { name: 'dry-run', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '204': { description: 'empty' } },
              },
            },
          },
        }),
      /Path parameter "dry-run" is not a TypeScript argument name/,
    )

    await assert.rejects(
      () =>
        runSpec({
          openapi: '3.0.3',
          info: { title: 'Pets', version: '1.0.0' },
          paths: {
            '/pets': {
              get: {
                tags: ['Pets'],
                responses: { '204': { description: 'empty' } },
              },
            },
          },
          components: {
            schemas: {
              'foo-bar': { type: 'string' },
            },
          },
        }),
      /Schema name "foo-bar" is not a TypeScript type name/,
    )
  })
})

async function runSpec(spec: unknown): Promise<string> {
  const parent = await mkdtemp(path.join(os.tmpdir(), 'codegen-run-'))
  const input = path.join(parent, 'openapi.json')
  const outDir = path.join(parent, 'generated')
  try {
    await writeFile(input, JSON.stringify(spec))
    await runGenerate({ input, outDir })
    return await readFile(path.join(outDir, 'services/Pets.ts'), 'utf8')
  } finally {
    await rm(parent, { recursive: true, force: true })
  }
}

function methodSource(source: string, name: string, next: string | undefined): string {
  const start = source.indexOf(`${name}(`)
  const end = next === undefined ? source.length : source.indexOf(`${next}(`)
  assert.ok(start >= 0, `missing ${name}`)
  assert.ok(end > start, `missing ${next ?? 'end'} after ${name}`)
  return source.slice(start, end)
}
