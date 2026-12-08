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
      assert.match(index, /export \{ ApiClient \}/)
      assert.match(note, /export type Note/)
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
      assert.match(sort, /export type ParamSort = "asc" \| "desc"/)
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

      await assert.rejects(() => runGenerate({ input, outDir }), /Path escapes the directory/)
      assert.equal(await readFile(outside, 'utf8'), 'untouched')
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})
