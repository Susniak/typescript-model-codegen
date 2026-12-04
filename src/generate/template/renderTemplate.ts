import { loadTemplate } from '@/generate/template/loadTemplate.js'
import type { TemplateContext, TemplateValue } from '@/generate/template/TemplateValue.js'

const OPEN_TAG = /\{\{#(each|if|join)\s+(\w+)(?:\s+separator="([^"]*)")?\}\}/
const VAR_TAG = /\{\{(\w+)\}\}/

/**
 * Renders a template with:
 * - `{{name}}` — string/boolean from scope
 * - `{{#each name}}...{{/each}}` — list of objects or strings (`{{this}}`)
 * - `{{#if name}}...{{/if}}` — truthy / non-empty
 * - `{{#join name separator=", "}}...{{/join}}` — list joined by separator
 */
export function renderTemplate(source: string, values: TemplateContext): string {
  return renderBlock(source, [values])
}

/** Loads `templates/{relativePath}` and fills placeholders. */
export function renderNamedTemplate(relativePath: string, values: TemplateContext): string {
  return renderTemplate(loadTemplate(relativePath), values)
}

function renderBlock(source: string, scopes: TemplateContext[]): string {
  let output = ''
  let cursor = 0

  while (cursor < source.length) {
    const slice = source.slice(cursor)
    const openMatch = OPEN_TAG.exec(slice)
    const varMatch = VAR_TAG.exec(slice)

    const openIndex = openMatch ? cursor + openMatch.index : Number.POSITIVE_INFINITY
    const varIndex =
      varMatch !== null && !varMatch[0]!.startsWith('{{#') && !varMatch[0]!.startsWith('{{/')
        ? cursor + varMatch.index
        : Number.POSITIVE_INFINITY

    if (openIndex === Number.POSITIVE_INFINITY && varIndex === Number.POSITIVE_INFINITY) {
      output += source.slice(cursor)
      break
    }

    if (varIndex < openIndex) {
      output += source.slice(cursor, varIndex)
      const key = varMatch![1]!
      output += stringifyValue(lookup(scopes, key), key)
      cursor = varIndex + varMatch![0]!.length
      continue
    }

    const match = openMatch!
    const absoluteOpen = cursor + match.index
    output += source.slice(cursor, absoluteOpen)

    const kind = match[1] as 'each' | 'if' | 'join'
    const key = match[2]!
    const separator = match[3] ?? ', '
    const bodyStart = absoluteOpen + match[0]!.length
    const closeIndex = findMatchingClose(source, bodyStart, kind)
    if (closeIndex === -1) {
      throw new Error(`Unclosed {{#${kind} ${key}}} block`)
    }

    const closeTag = `{{/${kind}}}`
    const body = stripStandaloneNewlines(source.slice(bodyStart, closeIndex))
    output += renderControlBlock(kind, key, body, separator, scopes)
    cursor = closeIndex + closeTag.length
  }

  return output
}

/**
 * Trims the newline immediately after `{{#...}}` / before `{{/...}}`
 * when block tags sit alone on their lines.
 */
function stripStandaloneNewlines(body: string): string {
  let result = body
  if (result.startsWith('\n')) {
    result = result.slice(1)
  }
  if (result.endsWith('\n')) {
    result = result.slice(0, -1)
  }
  return result
}

function findMatchingClose(
  source: string,
  bodyStart: number,
  kind: 'each' | 'if' | 'join',
): number {
  const openRe = new RegExp(`\\{\\{#${kind}\\s+\\w+(?:\\s+separator="[^"]*")?\\}\\}`, 'g')
  const closeRe = new RegExp(`\\{\\{\\/${kind}\\}\\}`, 'g')
  let depth = 1
  let index = bodyStart

  while (index < source.length && depth > 0) {
    openRe.lastIndex = index
    closeRe.lastIndex = index
    const nextOpen = openRe.exec(source)
    const nextClose = closeRe.exec(source)

    if (nextClose === null) {
      return -1
    }

    if (nextOpen !== null && nextOpen.index < nextClose.index) {
      depth += 1
      index = nextOpen.index + nextOpen[0].length
      continue
    }

    depth -= 1
    if (depth === 0) {
      return nextClose.index
    }
    index = nextClose.index + nextClose[0].length
  }

  return -1
}

function renderControlBlock(
  kind: 'each' | 'if' | 'join',
  key: string,
  body: string,
  separator: string,
  scopes: TemplateContext[],
): string {
  const value = lookup(scopes, key)

  if (kind === 'if') {
    return isTruthy(value) ? renderBlock(body, scopes) : ''
  }

  if (value === undefined) {
    throw new Error(`Missing template value "${key}"`)
  }
  if (!Array.isArray(value)) {
    throw new Error(`Template value "${key}" must be an array for #${kind}`)
  }

  const renderedItems = value.map((item) => renderBlock(body, [toItemScope(item), ...scopes]))
  return kind === 'join' ? renderedItems.join(separator) : renderedItems.join('\n')
}

function toItemScope(item: TemplateValue): TemplateContext {
  if (typeof item === 'string' || typeof item === 'boolean') {
    return { this: item }
  }
  if (Array.isArray(item)) {
    throw new Error('Nested raw arrays are not supported as each/join items')
  }
  return item
}

function isTruthy(value: TemplateValue | undefined): boolean {
  if (value === undefined || value === false || value === '') {
    return false
  }
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return true
}

function lookup(scopes: TemplateContext[], key: string): TemplateValue | undefined {
  for (const scope of scopes) {
    if (Object.hasOwn(scope, key)) {
      return scope[key]
    }
  }
  return undefined
}

function stringifyValue(value: TemplateValue | undefined, key: string): string {
  if (value === undefined) {
    throw new Error(`Missing template value "${key}"`)
  }
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false'
  }
  throw new Error(`Template value "${key}" must be a string (or use #each/#join/#if)`)
}
