import {
  aliasConflictingTypeName,
  rewriteConflictingTypeText,
} from '@/generate/services/aliasConflictingTypeName.js'
import { collectOperationTypeRefs } from '@/generate/services/collectOperationTypeRefs.js'
import { renderRequestPathExpression } from '@/generate/services/renderRequestPathExpression.js'
import { renderGeneratedFileHeader } from '@/generate/renderGeneratedFileHeader.js'
import { renderNamedTemplate } from '@/generate/template/renderTemplate.js'
import type { TemplateContext } from '@/generate/template/TemplateValue.js'
import type { ServiceOperation, TypeReference } from '@/models/ServiceOperation.js'

/**
 * Renders one domain service file extending `BaseService`.
 * Methods call `this.fetch.request<…>(…)`.
 */
export function renderServiceClassFile(
  domain: string,
  operations: ServiceOperation[],
  generatedAt: Date,
): string {
  const typeRefs = collectOperationTypeRefs(operations).map((ref) => {
    const alias = aliasConflictingTypeName(domain, ref)
    return {
      expression: alias === ref ? ref : `${ref} as ${alias}`,
    }
  })

  const methods = operations.map((operation) => buildMethodContext(domain, operation))

  return renderNamedTemplate('services/ServiceClass.tmpl', {
    header: renderGeneratedFileHeader(generatedAt),
    typeRefs,
    domain,
    methods,
  })
}

function buildMethodContext(domain: string, operation: ServiceOperation): TemplateContext {
  const summary = formatMethodSummary(operation.summary)

  return {
    httpMethod: operation.method.toUpperCase(),
    path: operation.path,
    summary,
    methodName: operation.methodName,
    responseType: formatTypeReference(domain, operation.response),
    args: buildMethodArgs(domain, operation),
    requestFields: buildRequestObjectFields(operation).map((code) => ({ code })),
  }
}

function buildMethodArgs(domain: string, operation: ServiceOperation): Array<{ code: string }> {
  const parts: Array<{ code: string }> = []

  for (const param of operation.pathParams) {
    parts.push({ code: `${param.name}: ${formatTypeReference(domain, param.type)}` })
  }

  if (operation.body !== undefined) {
    parts.push({ code: `body: ${formatTypeReference(domain, operation.body)}` })
  }

  if (operation.queryParams.length > 0) {
    const fields = operation.queryParams
      .map(
        (param) =>
          `${param.name}${param.required ? '' : '?'}: ${formatTypeReference(domain, param.type)}`,
      )
      .join('; ')
    const allOptional = operation.queryParams.every((param) => !param.required)
    parts.push({ code: `query${allOptional ? '?' : ''}: { ${fields} }` })
  }

  return parts
}

function buildRequestObjectFields(operation: ServiceOperation): string[] {
  const fields = [
    `method: '${operation.method.toUpperCase()}'`,
    `path: ${renderRequestPathExpression(operation.path)}`,
  ]

  if (operation.queryParams.length > 0) {
    fields.push('query')
  }

  if (operation.body !== undefined) {
    fields.push('body')
  }

  return fields
}

function formatTypeReference(domain: string, type: TypeReference): string {
  return rewriteConflictingTypeText(domain, type.text, type.refs)
}

/** Second JSDoc line. A leading newline survives the template `{{#if}}` trim. */
function formatMethodSummary(summary: string | undefined): string | false {
  if (summary === undefined) {
    return false
  }

  const line = summary.replace(/\s+/g, ' ').replace(/\*\//g, '* /').trim()
  if (line === '') {
    return false
  }

  return `\n   * ${line}`
}
