# typescript-model-codegen

Generate a typed TypeScript client from an OpenAPI 3 JSON document.

Point it at a spec. It writes an `ApiClient` with one class per tag, one method per operation, and one type per schema. The client calls the global `fetch`. After generation your app does not import this package: keep the generator as a dev dependency, commit the output or regenerate it in CI, and import the folder it wrote.

Version **0.0.3** is the current release. Node.js 20 or newer runs the generator. The generated client needs TypeScript 5 or newer. The package is [MIT](./LICENSE) licensed and ESM-only. Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

The generator reads a local spec file or fetches an `http`/`https` URL you set. It reads its own templates and the config file, then writes only inside `outDir`. It does not run on install. Importing the package does not touch the network or the output directory.

## Install

```bash
npm install --save-dev typescript-model-codegen
```

Add a script so the whole team runs the same command:

```json
{
  "scripts": {
    "codegen": "typescript-model-codegen"
  }
}
```

```bash
npm run codegen
```

## Quick start

Create `typescript-model-codegen.config.json` in the project root:

```json
{
  "input": "./openapi.json",
  "outDir": "src/generated"
}
```

```bash
npx typescript-model-codegen
```

```ts
import { ApiClient } from './src/generated'

const api = new ApiClient({
  baseUrl: 'https://api.example.com',
})

const health = await api.health.getHealth()
```

The two JSON fields are the whole generator configuration. Everything else below is how those fields are found, overridden, and how the generated client is configured at runtime.

## Generator configuration

Values are chosen in this order. The first one that is set wins, separately for each field:

1. A CLI flag (`--input`, `--out`) or the same field passed to `loadGeneratorConfig`.
2. A field in `typescript-model-codegen.config.json`.
3. For `outDir` only, the built-in default `generated`. `input` has no default. A run without it stops.

A flag overrides one field and leaves the other one to the file. A file that sets only `input` still gets the default `outDir`.

### Where the file is found

The file name is exactly `typescript-model-codegen.config.json`. The CLI looks in the current directory, then in each parent, and stops at the filesystem root. The nearest file wins. A file next to the command hides a file in a parent folder.

`--config <path>` skips that search and reads only the file you named. A relative `--config` path is resolved from the current directory. A missing file stops the run with `Config file not found`.

The file is strict JSON. Comments and trailing commas are rejected with `<file> is not valid JSON`. The top level must be an object. Any key other than `input` and `outDir` stops the run with `unknown field`. A present value must be a non-empty string.

`outDir` may be omitted. `input` has to be in the file or on the command line.

Paths inside the file are resolved from the directory that contains the file, so the output stays put when you run the command from somewhere else. `http://` and `https://` values are used as written. Absolute paths are used as written. A relative CLI path is resolved from the current directory, not from the config file.

### `input`

The OpenAPI document, as JSON.

|              |                                       |
| ------------ | ------------------------------------- |
| Config key   | `input`                               |
| CLI          | `--input <url-or-file>`               |
| Default      | none. The run stops until this is set |
| Programmatic | `loadGeneratorConfig({ input })`      |

A URL is fetched with `fetch`. Only `http` and `https` are accepted. `file:`, `data:`, and other schemes stop the run. A URL that embeds a username or password stops the run; download the document and pass the local path. Redirects are followed only while the next URL is still `http` or `https`, at most five times. The request times out after 30 seconds. A body larger than 20 MB stops the run. A non-2xx response stops the run with `Failed to fetch OpenAPI spec`. A local path is read as UTF-8 text. The document must be one JSON object with a non-empty string `openapi`, and `info.title` plus `info.version` as strings. YAML is not read; convert it first.

```json
{ "input": "https://api.example.com/openapi.json" }
```

```json
{ "input": "./spec/openapi.json" }
```

```bash
npx typescript-model-codegen --input ./openapi.json
```

The CLI form replaces only `input`. `outDir` still comes from the config file when the file sets it.

### `outDir`

The directory that receives the client. It is created when missing. On every successful run its contents are deleted and written again. A `.gitkeep` file in that directory is left in place. Point it at a folder that belongs to the client and to nothing else.

The run checks every generated path before it deletes anything. A path that normalizes outside `outDir` (for example a schema name `../../secret`) stops the run and leaves the previous output untouched. The run also refuses to replace the filesystem root, the home directory, any directory that contains the home directory, the current working directory, and any parent of the working directory. A symlink used as `outDir` is resolved first, and those same rules apply to the real path.

|              |                                   |
| ------------ | --------------------------------- |
| Config key   | `outDir`                          |
| CLI          | `--out <dir>`                     |
| Default      | `generated`                       |
| Programmatic | `loadGeneratorConfig({ outDir })` |

The default `generated` is resolved from the config file's directory when a file was found, and from the current directory when no file was found.

```json
{ "outDir": "src/generated" }
```

```bash
npx typescript-model-codegen --out ./tmp/client
```

`--out` replaces only the output directory. A one-off folder does not edit the config file.

### CLI flags

| Flag                    | What it sets                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `--config <file>`       | Which JSON file to read. Skips the parent search.               |
| `--input <url-or-file>` | The OpenAPI document. Overrides the file.                       |
| `--out <dir>`           | The output directory. Overrides the file.                       |
| `-h`, `--help`          | Prints usage and exits 0. Other flags are ignored for that run. |

An unknown flag exits 1 with `Unknown option`. A flag without a value exits 1 with `<flag> needs a value`. A bare path with no flag exits 1; the spec always goes through `--input`.

```bash
npx typescript-model-codegen --help
npx typescript-model-codegen --config ./typescript-model-codegen.config.json
npx typescript-model-codegen --input ./openapi.json --out src/generated
```

### Defaults

When a field is left unset:

| Field    | Default                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------- |
| `input`  | none. Set it in the file or pass `--input`                                                            |
| `outDir` | `generated` in the current directory, or beside the config file when a file exists and omits `outDir` |

`defaultGeneratorConfig` exports `outDir` only. `input` has no default.

### From a script

Importing the package does not run the CLI.

```ts
import { loadGeneratorConfig, runGenerate } from 'typescript-model-codegen'

const config = await loadGeneratorConfig({
  cwd: process.cwd(),
  configPath: './typescript-model-codegen.config.json',
  input: './openapi.json',
  outDir: './src/generated',
})

await runGenerate(config)
```

`loadGeneratorConfig` accepts every override. Each one is optional.

| Field        | Effect when set                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `cwd`        | Directory the search starts from, and the base for relative `configPath`, `input`, and `outDir`. Defaults to `process.cwd()`. |
| `configPath` | Read this file only. A relative path is resolved from `cwd`.                                                                  |
| `input`      | OpenAPI URL or file. Wins over the file and the default. A relative path is resolved from `cwd`.                              |
| `outDir`     | Output directory. Wins over the file and the default. A relative path is resolved from `cwd`.                                 |

The object passed to `runGenerate` is the resolved result: `input` is an absolute path or a URL, and `outDir` is an absolute path.

```ts
await runGenerate({
  input: '/abs/openapi.json',
  outDir: '/abs/src/generated',
})
```

## A worked example

`openapi.json`:

```json
{
  "openapi": "3.0.3",
  "info": { "title": "Example API", "version": "1.0.0" },
  "paths": {
    "/health": {
      "get": {
        "tags": ["Health"],
        "operationId": "getHealth",
        "summary": "Service status",
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": { "$ref": "#/components/schemas/Health" }
              }
            }
          }
        }
      }
    },
    "/pets/{id}": {
      "patch": {
        "tags": ["Pets"],
        "summary": "Update a pet",
        "operationId": "updatePet",
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": { "type": "string" }
          },
          {
            "name": "dryRun",
            "in": "query",
            "schema": { "type": "boolean" }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": { "$ref": "#/components/schemas/UpdatePet" }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Updated",
            "content": {
              "application/json": {
                "schema": { "$ref": "#/components/schemas/Pet" }
              }
            }
          }
        }
      }
    }
  },
  "components": {
    "schemas": {
      "Health": {
        "type": "object",
        "required": ["status"],
        "properties": {
          "status": { "type": "string", "enum": ["ok", "down"] }
        }
      },
      "Pet": {
        "type": "object",
        "required": ["id", "name"],
        "properties": {
          "id": { "type": "string" },
          "name": { "type": "string" },
          "notes": { "type": "string", "nullable": true }
        }
      },
      "UpdatePet": {
        "type": "object",
        "properties": {
          "name": { "type": "string" }
        }
      }
    }
  }
}
```

```bash
npx typescript-model-codegen --input ./openapi.json --out src/generated
```

```text
src/generated/
  index.ts
  ApiClient.ts
  helpers/
  services/Health.ts
  services/Pets.ts
  services/index.ts
  types/Health.ts
  types/HealthStatus.ts
  types/Pet.ts
  types/UpdatePet.ts
  types/index.ts
```

Every file starts with a banner that records when it was generated. The next run replaces the folder. Edit the spec, not the output.

```ts
import { ApiClient } from './src/generated'

const api = new ApiClient({ baseUrl: 'https://api.example.com' })

const health = await api.health.getHealth()
const pet = await api.pets.updatePet('pet_1', { name: 'Nori' }, { dryRun: true })
```

## Client configuration

`new ApiClient(config)` takes one object. `baseUrl` is required. The other fields are optional.

### `baseUrl`

String. The origin and any path prefix, for example `https://api.example.com` or `https://example.com/api`. A trailing slash is removed. Each call joins this with the operation path, so `/health` becomes `https://api.example.com/health`.

### `headers`

`Record<string, string>`. Sent on every request. Keys here override the default `Content-Type: application/json` when the names match. Typical use is a static `Authorization` token.

```ts
const api = new ApiClient({
  baseUrl: 'https://api.example.com',
  headers: { Authorization: `Bearer ${token}` },
})
```

### `getHeaders`

`(client: ApiClient) => Record<string, string> | Promise<Record<string, string>>`.

Called on every request. The result is spread over `headers`, so the same key from `getHeaders` wins. The function receives the live `ApiClient`, which is how a refresh call can use another service on the same client.

```ts
const api = new ApiClient({
  baseUrl: 'https://api.example.com',
  headers: { 'X-App': 'web' },
  getHeaders: async (client) => ({
    Authorization: `Bearer ${await readAccessToken(client)}`,
  }),
})
```

Header order on the wire:

1. `Content-Type: application/json`
2. `headers`
3. `await getHeaders(client)`
4. Headers passed straight to `ApiFetch.request` by a subclass

Generated service methods do not take a headers argument. Put auth on `headers` or `getHeaders`.

### `Fetch`

A class that extends `ApiFetch`, not an instance. When omitted, the client uses `ApiFetch`. The client constructs it and builds a new one after `setConfig` when `Fetch` changes. Use it for logging, retries, or a different error shape.

```ts
import { ApiClient, ApiFetch, type ApiFetchRequest } from './src/generated'

class LoggingFetch extends ApiFetch {
  override async request<TResponse>(input: ApiFetchRequest): Promise<TResponse> {
    console.log(input.method, input.path)
    return super.request(input)
  }
}

const api = new ApiClient({
  baseUrl: 'https://api.example.com',
  Fetch: LoggingFetch,
})
```

### `setConfig`

Replaces the whole client configuration after construction. The updater receives a snapshot of the previous values and returns the next full config. Services keep working against the new values; you do not build a second `ApiClient`.

```ts
api.setConfig((previous) => ({
  ...previous,
  headers: { Authorization: `Bearer ${nextToken}` },
}))
```

The snapshot's `headers` object is a copy. Mutating it does not change the client. Return every field you still want, including `baseUrl`.

### What one call does

- Bodies are sent with `JSON.stringify`.
- Query values `null` and `undefined` are left off the URL. Anything else is sent with `String(value)`, so query parameters should be strings, numbers, or booleans.
- Path parameters go through `encodeURIComponent`.
- `credentials` is `include`, so a browser sends cookies for `baseUrl`.
- A success status with no JSON body, including `204`, resolves to `void`. When an operation has several `2xx` responses, the return type is a union of those results (`Pet | void`).
- Any other success response must be JSON. The client returns `response.json()` typed as the spec says.
- A failed response throws `Error`. A JSON body `{ "error": "..." }` becomes that string. Otherwise the message is `Request failed (404)` with the status code.

There is no runtime validation. The types describe the spec. The values are whatever the server returned.

## How names and arguments are chosen

**Class.** The first tag, in PascalCase (`pets` becomes `Pets`, `order-items` becomes `OrderItems`). With no tag, the first path segment is used. With neither, the class is `Default`. The property on `ApiClient` is that name with a lower-case first letter: `api.pets`.

**Method.** `operationId` when it is a JavaScript identifier. Otherwise the method and the path: `PATCH /pets/{id}` becomes `patchPetsById`. A `{param}` segment becomes `ByParam`. Two operations that would share a name get a numeric suffix (`updatePet2`).

**Arguments, in this order.**

1. Path parameters, always required, in spec order. Parameters declared on the path item come first. An operation parameter with the same name and location replaces the path-item one.
2. The JSON body, when the operation has one.
3. One object for the query parameters. That object is optional when every query parameter is optional.

```ts
updatePet(id: string, body: UpdatePet, query?: { dryRun?: boolean }): Promise<Pet>
```

**Types.** Each `components.schemas` entry becomes `types/<Name>.ts`. A nested `enum` or `const` is lifted into its own type. In the sample, `Health.status` becomes `HealthStatus`. Identical value lists share one type. A schema that is itself an enum stays a union of literals in its own file.

When a schema has the same name as its service class, the service imports it under an alias: `import type { Health as HealthType }`.

Relative imports in the output use a `.js` extension (`from './helpers/index.js'`). That compiles with TypeScript `moduleResolution` of `bundler`, `node16`, and `nodenext`. The client uses the global `fetch` in browsers and in Node.js 20+.

## What the spec should contain

- OpenAPI 3, as JSON.
- `openapi`, `info.title`, and `info.version` as strings.
- Models under `components.schemas`.
- Schema `$ref` values of the form `#/components/schemas/Pet`. Parameters, request bodies, and responses may use `#/components/parameters/…`, `#/components/requestBodies/…`, and `#/components/responses/…`. Those references are resolved before types are generated, and a parameter on the path item applies to every operation on that path. A missing target stops the run with `Unresolved $ref`. A cycle stops the run with `Cyclic $ref`. Any other `$ref` stops the run with `Unsupported schema $ref` or `Unsupported $ref`.
- Operations on `get`, `put`, `post`, `delete`, or `patch`.
- A JSON schema on the bodies and success payloads you want typed. `application/json` is preferred. Another media type is used only when JSON is absent, and the body is still sent as JSON.
- A tag on each operation when the class name matters.
- An `operationId` when the method name should stay stable.

| Spec                                         | TypeScript                                                     |
| -------------------------------------------- | -------------------------------------------------------------- |
| `string`, `boolean`                          | `string`, `boolean`                                            |
| `integer`, `number`                          | `number`                                                       |
| `array`                                      | `T[]`, or a tuple when `items` is an array                     |
| `object`                                     | an object type, properties sorted by name                      |
| `enum`, `const`                              | a union of literals                                            |
| `oneOf`, `anyOf`                             | a union                                                        |
| `allOf`                                      | an intersection                                                |
| `nullable: true`, or `type` including `null` | `T \| null`                                                    |
| `additionalProperties`                       | `Record<string, T>`, or an index signature beside named fields |
| missing from `required`, and no `default`    | an optional property (`name?: T`)                              |

`format` (`date-time`, `uuid`, and the rest) stays `string` or `number`. A `default` makes the property required in the type, because the server is telling you the value will be present.

This version skips header and cookie parameters, `head`, `options`, `trace`, `servers`, security schemes, callbacks, webhooks, and links. `discriminator` does not narrow a union. Error payloads are not typed. Every success response in the `2xx` range contributes to the return type: JSON payloads are unioned in status-code order, and a status with no JSON body, including `204`, contributes `void`.

## License

[MIT](./LICENSE)
