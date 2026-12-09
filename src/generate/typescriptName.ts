const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/**
 * Words that cannot be a TypeScript type alias, plus strict-mode bindings.
 * `string`, `object`, and `null` fail as `export type` names.
 */
const RESERVED_TYPE_NAMES = new Set([
  'any',
  'await',
  'bigint',
  'boolean',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'never',
  'new',
  'null',
  'number',
  'object',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'static',
  'string',
  'super',
  'switch',
  'symbol',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'unknown',
  'var',
  'void',
  'while',
  'with',
  'yield',
])

/** Bindings banned in strict mode in addition to reserved words. */
const STRICT_BINDINGS = new Set(['arguments', 'eval'])

/**
 * Stops generation when a schema or enum name cannot be `export type Name`.
 * Renaming would change the import path, so the spec has to use an identifier.
 */
export function assertTypeName(name: string, label: string): void {
  if (!IDENTIFIER.test(name) || RESERVED_TYPE_NAMES.has(name)) {
    throw new Error(
      `${label} "${name}" is not a TypeScript type name. Use an identifier such as Pet or PetStatus.`,
    )
  }
}

/**
 * Stops generation when a tag or path segment cannot be a service class name.
 * `toPascalCase("---")` is empty and `toPascalCase("123abc")` starts with a digit.
 */
export function assertServiceName(name: string, source: string): void {
  if (IDENTIFIER.test(name)) {
    return
  }

  const resolved = name.length > 0 ? ` ("${name}")` : ''
  throw new Error(
    `Service name from ${source} is not a TypeScript class name${resolved}. Use a tag such as Pet or OrderItems.`,
  )
}

/**
 * Stops generation when a path parameter cannot be a function argument.
 * Query fields can be quoted; path arguments cannot.
 */
export function assertBindingName(name: string, label: string): void {
  if (!IDENTIFIER.test(name) || RESERVED_TYPE_NAMES.has(name) || STRICT_BINDINGS.has(name)) {
    throw new Error(
      `${label} "${name}" is not a TypeScript argument name. Use an identifier such as petId.`,
    )
  }
}
