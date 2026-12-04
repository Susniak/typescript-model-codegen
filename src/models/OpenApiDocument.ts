import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * Minimal OpenAPI 3.x document shape used by the generator pipeline.
 */
export type OpenApiDocument = {
  openapi: string
  info: {
    title: string
    version: string
  }
  paths?: Record<string, OpenApiPathItem>
  components?: {
    schemas?: Record<string, JsonSchema>
  }
}

export type OpenApiPathItem = {
  get?: OpenApiOperation
  put?: OpenApiOperation
  post?: OpenApiOperation
  delete?: OpenApiOperation
  patch?: OpenApiOperation
  options?: OpenApiOperation
  head?: OpenApiOperation
  trace?: OpenApiOperation
}

export type OpenApiOperation = {
  operationId?: string
  summary?: string
  tags?: string[]
  parameters?: OpenApiParameter[]
  requestBody?: OpenApiRequestBody
  responses?: Record<string, OpenApiResponse>
}

export type OpenApiParameter = {
  name: string
  in: 'path' | 'query' | 'header' | 'cookie' | string
  required?: boolean
  schema?: JsonSchema
}

export type OpenApiRequestBody = {
  required?: boolean
  content?: Record<string, OpenApiMediaType>
}

export type OpenApiResponse = {
  description?: string
  content?: Record<string, OpenApiMediaType>
}

export type OpenApiMediaType = {
  schema?: JsonSchema
}
