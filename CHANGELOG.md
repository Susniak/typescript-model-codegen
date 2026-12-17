# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.1] - 2026-12-17

### Fixed

- An optional field beside `additionalProperties` adds `undefined` to the index signature, so `name?: T` stays assignable. A required field, and a field with `default`, do not. An index of `unknown` stays `unknown`.
- An `allOf` member that only has annotations or validation keywords, such as `minimum`, `pattern`, or `readOnly`, is dropped instead of becoming `unknown`. A member that has its own `type` stays in the intersection.
- When a schema name matches the service class, the `Type` alias no longer rewrites a string literal. `"Health"` stays `"Health"`, and the type reference becomes `HealthType`.

## [1.1.0] - 2026-12-13

### Added

- A `multipart/form-data` request body is an object argument and is sent as `FormData`. `format: binary` is a `Blob`. Strings, numbers, and booleans are text parts. Objects are JSON parts. Arrays repeat the field name unless `explode` is false, which sends one comma-separated part for strings, numbers, or booleans. The client leaves `Content-Type` unset so fetch can add the boundary. JSON, `text/*`, and `application/octet-stream` still win when the same operation lists them.

## [1.0.0] - 2026-12-09

First stable release.

### Added

- `ClientConfig.credentials` sets the fetch credentials mode. Omitted means `include`.
- `ClientConfig.fetch` sets the fetch implementation for one client. Omitted means the global `fetch` at call time.
- A response that `ApiFetch` does not return throws `ApiError` with `status`, `headers`, and `body`. A JSON body `{ "error": "..." }` is still the error message when `error` is a non-empty string.
- Query parameters whose schema is an array are typed as that array. With `style: form` and `explode: true` (the default), values are sent as repeated keys (`tags=a&tags=b`). `explode: false` sends one comma-separated value.
- A `text/*` request body is a `string` and is sent as text. `application/octet-stream` is a `Blob`.
- `--check` builds the client in memory, compares it with `outDir`, and exits 1 when they differ. It does not write.

### Changed

- A request body whose content type is not JSON, text, or `application/octet-stream` stops generation. `multipart/form-data` is not supported yet.
- Generated files no longer include a timestamp. An unchanged spec leaves the output byte-for-byte the same.
- Calls with no body do not send `Content-Type`.
- A JSON success response with no schema is `unknown`.

### Fixed

- Success responses use the same media types as request bodies. `application/json` and any `+json` type are parsed as JSON, `text/*` is a string, and `application/octet-stream` is a `Blob`. Any other success content type stops generation.
- Among JSON entries that have a schema, `application/json` wins, then the first `+json` type. JSON with no schema does not block text or `application/octet-stream`.
- `2XX` counts as a success status. When the spec documents no success status, the `default` response is the return type. A documented success leaves `default` out of that type.
- `allOf`, `oneOf`, and `anyOf` keep `properties`, `required`, and `additionalProperties` written on the same schema.
- An index signature beside named fields is a union of the map type and those field types. `{ "type": "object", "additionalProperties": false }` with no fields is `Record<string, never>`.
- A query parameter with no schema is `string | number | boolean | null`.
- A schema name or path parameter that is not a TypeScript identifier stops generation. A query name that is not an identifier is quoted.
- A tag or path segment that is not a TypeScript class name stops generation. A path segment that becomes nothing still uses `Default`.
- `operationId` values `constructor`, `rebindFetch`, `fetch`, `config`, and `createFetch` use the path name instead of overriding the service class.
- A `{name}` in the path with no `path` parameter stops generation.
- An object query schema stops generation.
- A path item `$ref` stops generation instead of dropping that path.

## [0.0.3] - 2026-12-08

### Added

- `$ref` values under `components.parameters`, `components.requestBodies`, and `components.responses` are resolved before types are generated.
- Parameters declared on a path item apply to every operation on that path. An operation parameter with the same name and location replaces the path-item one.

### Fixed

- An operation with several `2xx` responses returns a union of those results. A success status with no JSON body, including `204`, contributes `void`, so a `200` with a model and a `204` is `Pet | void`.

## [0.0.2] - 2026-12-05

Released before this changelog existed.

## [0.0.1] - 2026-11-24

Released before this changelog existed.

## [0.0.0-stage] - 2026-11-24

Released before this changelog existed.
