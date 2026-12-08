# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
