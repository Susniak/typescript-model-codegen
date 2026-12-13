import type { JsonSchema } from '@/models/JsonSchema.js'

/**
 * Minimal OpenAPI 3.x document shape used by the generator pipeline.
 * Parameters, request bodies, and responses may be `$ref`s into `components`.
 * Path-item `parameters` apply to every operation on that path.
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
    parameters?: Record<string, OpenApiParameterOrRef>
    requestBodies?: Record<string, OpenApiRequestBodyOrRef>
    responses?: Record<string, OpenApiResponseOrRef>
  }
}

export type OpenApiPathItem = {
  /**
   * Path-item references are rejected. OpenAPI 3 allows them, and a silent skip
   * would drop every operation on that path.
   */
  $ref?: string
  /** Parameters inherited by every operation on this path. */
  parameters?: OpenApiParameterOrRef[]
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
  parameters?: OpenApiParameterOrRef[]
  requestBody?: OpenApiRequestBodyOrRef
  responses?: Record<string, OpenApiResponseOrRef>
}

/** Local component reference, for example `#/components/parameters/PetId`. */
export type OpenApiReference = {
  $ref: string
}

export type OpenApiParameter = {
  name: string
  in: 'path' | 'query' | 'header' | 'cookie' | string
  required?: boolean
  /** Query serialization. Defaults to `form`. */
  style?: string
  /** When `style` is `form`, defaults to `true` (repeated keys for arrays). */
  explode?: boolean
  schema?: JsonSchema
}

export type OpenApiParameterOrRef = OpenApiParameter | OpenApiReference

export type OpenApiRequestBody = {
  required?: boolean
  content?: Record<string, OpenApiMediaType>
}

export type OpenApiRequestBodyOrRef = OpenApiRequestBody | OpenApiReference

export type OpenApiResponse = {
  description?: string
  content?: Record<string, OpenApiMediaType>
}

export type OpenApiResponseOrRef = OpenApiResponse | OpenApiReference

/** Per-property serialization for a `multipart/form-data` or form-urlencoded body. */
export type OpenApiEncoding = {
  contentType?: string
  headers?: Record<string, unknown>
  style?: string
  explode?: boolean
  allowReserved?: boolean
}

export type OpenApiMediaType = {
  schema?: JsonSchema
  encoding?: Record<string, OpenApiEncoding>
}
