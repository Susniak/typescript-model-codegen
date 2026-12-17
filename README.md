# typescript-model-codegen

Generate a typed TypeScript client from an OpenAPI 3 JSON document.

Point it at a spec. It writes an `ApiClient`, one service class for the first tag of each operation, one method for each `get`, `put`, `post`, `delete`, and `patch`, and one type for each schema. A nested `enum` or `const` can add another type file. The client calls `fetch`: the global one, or a function passed on the config. After generation your app does not import this package: keep the generator as a dev dependency, commit the output or regenerate it in CI, and import the folder it wrote.

Version **1.0.0** is the first stable release. Node.js 20 or newer runs the generator. The generated client needs TypeScript 5 or newer. The package is [MIT](./LICENSE) licensed and ESM-only. Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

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
| `--check`               | Compare a fresh client with `outDir` and write nothing. Exit 1. |
| `-h`, `--help`          | Prints usage and exits 0. Other flags are ignored for that run. |

An unknown flag exits 1 with `Unknown option`. A flag without a value exits 1 with `<flag> needs a value`. A bare path with no flag exits 1; the spec always goes through `--input`.

```bash
npx typescript-model-codegen --help
npx typescript-model-codegen --config ./typescript-model-codegen.config.json
npx typescript-model-codegen --input ./openapi.json --out src/generated
npx typescript-model-codegen --check
```

`--check` is not a field in the config file. It builds the client in memory and compares that tree with `outDir`. A root `.gitkeep` is ignored, the same way a normal run leaves it in place. A missing directory, a missing file, a different file, or a leftover file exits 1. Nothing is written, so a failing check does not repair the folder. Use it in CI when the app commits the generated client instead of importing this package.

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
await runGenerate(config, { check: true })
```

`check: true` is the same comparison as `--check`. It throws when `outDir` does not match, and it does not write.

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

Every file starts with a banner that says not to edit it by hand. The banner has no timestamp, so a second run leaves the folder byte-for-byte unchanged when the spec has not changed. The next run still replaces the folder. Edit the spec, not the output.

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

`Record<string, string>`. Sent on every request. Keys here override the call's `Content-Type` when the names match. Typical use is a static `Authorization` token.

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

1. `Content-Type` when the call has a body, except `multipart/form-data`. JSON uses `application/json` unless the spec names another JSON type, such as `application/problem+json`. A `text/*` body uses that media type (`text/plain`, `text/csv`, and the rest). `application/octet-stream` uses that name. A multipart body does not set `Content-Type`, so fetch can add the boundary. A call with no body does not set `Content-Type`. A `Content-Type` in `headers` or `getHeaders` is still sent.
2. `headers`
3. `await getHeaders(client)`
4. Headers passed straight to `ApiFetch.request` by a subclass

Generated service methods do not take a headers argument. Put auth on `headers` or `getHeaders`.

### `credentials`

`RequestCredentials`. Omitted means `include`, so a browser sends cookies for `baseUrl`. `omit` sends none. `same-origin` sends them only when the page and `baseUrl` share an origin.

```ts
const api = new ApiClient({
  baseUrl: 'http://localhost:3000',
  credentials: 'omit',
})
```

`omit` is the usual local setup when the dev server answers with `Access-Control-Allow-Origin: *`.

### `fetch`

A function with the same call signature as the global `fetch`. Omitted means `globalThis.fetch` at the moment of the call, so a test that replaces the global still applies. Pass a function when this client should use its own implementation.

```ts
const api = new ApiClient({
  baseUrl: 'https://api.example.com',
  fetch: apiFetch,
})
```

### `Fetch`

A class that extends `ApiFetch`, not an instance. When omitted, the client uses `ApiFetch`. The client constructs it and builds a new one after `setConfig` when `Fetch` changes. `super.request` builds the URL, encodes the body, and throws `ApiError` when the response is not one of the success encodings for that call, so a subclass can log or retry from `status` and `headers`.

```ts
import { ApiClient, ApiError, ApiFetch, type ApiFetchRequest } from './src/generated'

class LoggingFetch extends ApiFetch {
  override async request<TResponse>(input: ApiFetchRequest): Promise<TResponse> {
    console.log(input.method, input.path)
    return super.request(input)
  }
}

class RetryFetch extends ApiFetch {
  override async request<TResponse>(input: ApiFetchRequest): Promise<TResponse> {
    try {
      return await super.request(input)
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) {
        return super.request(input)
      }
      throw error
    }
  }
}

const api = new ApiClient({
  baseUrl: 'https://api.example.com',
  Fetch: RetryFetch,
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

The snapshot's `headers` object is a copy. Mutating it does not change the client. Return every field you still want, including `baseUrl`. Spreading `previous` keeps `credentials` and `fetch`.

### What one call does

- A JSON body is sent with `JSON.stringify`. A `text/*` body is a `string` and is sent unchanged. An `application/octet-stream` body is a `Blob`. A `multipart/form-data` body is an object and is sent as `FormData`. `format: binary` is a `Blob`, and a `File` keeps its name. `format: byte` stays a string. A string, number, or boolean is a text part. An object is one part whose bytes are `JSON.stringify` of the value and whose type is `application/json`. An array repeats the part name when `explode` is true, which is the default. `explode: false` on an array of strings, numbers, or booleans sends one comma-separated part. `null`, `undefined`, and an empty array are left out. The client does not set `Content-Type` on that call. Any other request content type stops generation.
- Query values `null` and `undefined` are left off the URL. A string, number, or boolean is sent with `String(value)`. An array of those is repeated (`tags=a&tags=b`) when the parameter uses `style: form` and `explode: true`, which is the default. `explode: false` sends one comma-separated value (`ids=1,2`). An empty array is left off. Array items have to be strings, numbers, or booleans. Any array style other than `form` stops generation. An object schema stops generation.
- Path parameters go through `encodeURIComponent`.
- `credentials` defaults to `include`, so a browser sends cookies for `baseUrl`. `omit` and `same-origin` are the other modes.
- The request goes through `config.fetch` when it is set, and through the global `fetch` otherwise.
- A success status uses the same content types as a request body. The chosen JSON type, `application/json` or a `+json` type, is parsed as JSON. `text/*` is returned as a string. `application/octet-stream` is a `Blob`. A status with no body, including `204`, resolves to `void`. When the chosen JSON entry has no schema, the type is `unknown`. Any other success content type stops generation. When an operation has several success statuses, the return type is a union of those results (`Pet | void`). `2XX` counts as a success status. When no success status is documented, the `default` response is that return type. A documented success leaves `default` out of the union.
- A failed response throws `ApiError`. `status`, `headers`, and `body` are the response. `body` is parsed JSON when the content type is `application/json` or ends with `+json` and the text parses, the raw text otherwise, and `undefined` when the body is empty. A JSON body `{ "error": "..." }` becomes `message` when `error` is a non-empty string. Otherwise `message` is `Request failed (404)` with the status code. A success response whose content type is not one of the encodings for that call, or JSON that does not parse, throws `ApiError` with the raw body. A failure inside `fetch` itself, such as a dropped connection, rejects with that error and is not an `ApiError`.

There is no runtime validation. The types describe the spec. The values are whatever the server returned.

## How names and arguments are chosen

**Class.** The first tag only, in PascalCase (`pets` becomes `Pets`, `order-items` becomes `OrderItems`). Later tags on the same operation do not create another class. With no tag, the first path segment is used. A segment that is only a parameter (`/{tenant}/ping`) uses the name inside the braces (`Tenant`). A path segment that becomes nothing after PascalCase (`---`), and a path with no segment, use the class `Default`. A tag that becomes nothing (`---`), or a tag or path segment that is not a TypeScript class name (`123abc`), stops the run. The property on `ApiClient` is that name with a lower-case first letter: `api.pets`, and `api.default` for `Default`.

**Method.** `operationId` when it is a JavaScript identifier, except `constructor`, `rebindFetch`, `fetch`, `config`, and `createFetch`. Those five names would override the service class, so they fall through to the path name, as does an `operationId` that is not an identifier (`get-widget`). The path name is the method plus the path: `PATCH /pets/{id}` becomes `patchPetsById`. A `{param}` segment becomes `ByParam`. Two operations in the same class that would share a name get a numeric suffix (`updatePet2`).

**Arguments, in this order.**

1. Path parameters, always required, in spec order. Parameters declared on the path item come first. An operation parameter with the same name and location replaces the path-item one. Every `{name}` in the path must be declared as a `path` parameter. A missing declaration stops the run. A `query` parameter with the same name does not count. A path parameter that is not an identifier stops the run.
2. The request body, when the operation has one. The argument is required. `requestBody.required: false` does not make it optional. JSON uses the schema type. `text/*` is `string`. `application/octet-stream` is `Blob`. `multipart/form-data` is an object of the named properties. `format: binary` on a property is `Blob`. A `$ref` with no binary property stays that named type.
3. One object for the query parameters. That object is optional when every query parameter is optional. An array schema stays an array, for example `tags?: string[]`. A query name that is not an identifier is quoted (`"dry-run"?: boolean`). A query parameter with no schema, or a schema that has none of `$ref`, `type`, `enum`, `const`, `oneOf`, `anyOf`, `allOf`, `properties`, `items`, or `additionalProperties`, is `string | number | boolean | null`. An object schema stops the run.

```ts
updatePet(id: string, body: UpdatePet, query?: { dryRun?: boolean }): Promise<Pet>
listPets(query?: { tags?: string[] }): Promise<Pet[]>
upload(body: Blob): Promise<void>
uploadPet(body: { file: Blob; name?: string }): Promise<void>
```

**Types.** Each `components.schemas` entry becomes `types/<Name>.ts`. The name has to be a TypeScript type name (`Pet`, `PetStatus`). `foo-bar`, `Foo.Bar`, and reserved words such as `string` or `default` stop the run. A nested `enum` or `const` is lifted into its own type. In the sample, `Health.status` becomes `HealthStatus`. Identical value lists share one type. A schema that is itself an enum stays a union of literals in its own file.

When a schema has the same name as its service class, the service imports it under an alias: `import type { Health as HealthType }`.

Relative imports in the output use a `.js` extension (`from './helpers/index.js'`). That compiles with TypeScript `moduleResolution` of `bundler`, `node16`, and `nodenext`. The client uses the global `fetch` in browsers and in Node.js 20+, unless `fetch` on the config passes another implementation.

## What the spec should contain

- OpenAPI 3, as JSON.
- `openapi`, `info.title`, and `info.version` as strings.
- Models under `components.schemas`.
- Schema `$ref` values of the form `#/components/schemas/Pet`. Parameters, request bodies, and responses may use `#/components/parameters/…`, `#/components/requestBodies/…`, and `#/components/responses/…`. Those references are resolved before types are generated, and a parameter on the path item applies to every operation on that path. A missing target stops the run with `Unresolved $ref`. A cycle stops the run with `Cyclic $ref`. A path item that is a `$ref` stops the run with `Unsupported $ref`. Any other `$ref` stops the run with `Unsupported schema $ref` or `Unsupported $ref`.
- Operations on `get`, `put`, `post`, `delete`, or `patch`.
- A schema on the JSON bodies and success payloads you want typed. Among JSON entries that have a schema, `application/json` wins, then the first `+json` type. Parameters such as `charset` are stripped first, so `application/json; charset=utf-8` is `application/json`. JSON with no schema does not block `text/*`, `application/octet-stream`, or `multipart/form-data`. A response that is only schemaless JSON is `unknown`. A request that is only schemaless JSON has no body argument. A body may instead be `text/*` (a `string`), `application/octet-stream` (a `Blob`), or `multipart/form-data` (an object sent as form fields). Success responses use JSON, `text/*`, and `application/octet-stream` only. Among request content types, JSON with a schema wins, then `text/*`, then `application/octet-stream`, then `multipart/form-data`. A content type that was not chosen is ignored. `application/xml` and any other content type stop the run. A multipart schema has to be an object with named properties. `additionalProperties`, `oneOf`, and `anyOf` on that object stop the run. A file property is `type: string` with `format: binary`. A nested binary value, part headers, `allowReserved: true`, a `style` other than `form`, and `explode: false` on anything except an array of strings, numbers, or booleans stop the run. A part `contentType` has to be the default for that property, or be omitted: `text/plain` for strings, numbers, and booleans, and `application/json` for objects. On a file, `contentType` is not written onto the part; the `Blob` type is. A file `contentType` of JSON or `text/*` stops the run.
- A tag on each operation when the class name matters.
- An `operationId` when the method name should stay stable. `constructor`, `rebindFetch`, `fetch`, `config`, and `createFetch` do not stay: each becomes the path name.

| Spec                                         | TypeScript                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `string`, `boolean`                          | `string`, `boolean`                                                                                                                                                                                                                                           |
| `integer`, `number`                          | `number`                                                                                                                                                                                                                                                      |
| `array`                                      | `T[]`, or a tuple when `items` is an array                                                                                                                                                                                                                    |
| `object`                                     | an object type, properties sorted by name. No properties and no `additionalProperties` is `Record<string, unknown>`                                                                                                                                           |
| `enum`, `const`                              | a union of literals                                                                                                                                                                                                                                           |
| `oneOf`, `anyOf`                             | a union, intersected with fields written beside it                                                                                                                                                                                                            |
| `allOf`                                      | an intersection, including fields written beside it                                                                                                                                                                                                           |
| `nullable: true`, or `type` including `null` | `T \| null`                                                                                                                                                                                                                                                   |
| `additionalProperties`                       | `Record<string, T>` with no named fields. Beside fields, `[key: string]` is a union of `T`, the field types, and `undefined` when a field is optional. `true` is `unknown`. `false` with no fields is `Record<string, never>`; beside fields it adds no index |
| missing from `required`, and no `default`    | an optional property (`name?: T`)                                                                                                                                                                                                                             |

`additionalProperties` is `Record<string, T>` when the object has no named fields. Beside named fields it is an index signature, and that index is a union of `T` and the named field types, so `id: number` with `additionalProperties: { "type": "string" }` is `[key: string]: string | number`. An optional field adds `undefined`, because `name?: T` is not assignable to an index that omits it. `unknown` stays `unknown`. `additionalProperties: true` is `unknown`. `additionalProperties: false` with no fields is `Record<string, never>`. `false` beside named fields adds no index.

`format` (`date-time`, `uuid`, and the rest) stays `string` or `number`. A `default` makes the property required in the type, because the server is telling you the value will be present. `readOnly` and `writeOnly` do not change the type. An `allOf` member that only has those annotations, or a validation keyword such as `minimum` or `pattern`, is dropped instead of becoming `unknown`.

This version skips header and cookie parameters, `head`, `options`, `trace`, `servers`, security schemes, callbacks, webhooks, and links. `discriminator` does not narrow a union. Error payloads are not typed. Query arrays only support `style: form`, and their items have to be strings, numbers, or booleans. An object query schema stops generation. Request bodies other than JSON, `text/*`, `application/octet-stream`, and `multipart/form-data` are not generated. Success bodies other than JSON, `text/*`, and `application/octet-stream` are not generated. Every numeric `2xx` status and the range `2XX` contribute to the return type, in status-code order. A status with no body, including `204`, contributes `void`. When none of those statuses exist, `default` is the return type. A `{name}` in the path with no `path` parameter stops generation. A tag or path segment that is not a class name stops generation. `requestBody.required` is not read: the body argument is required whenever the operation has a body.

## License

[MIT](./LICENSE)
