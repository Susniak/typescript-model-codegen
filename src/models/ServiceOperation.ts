export type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'patch'

export type TypeReference = {
  /** TypeScript type text (named type or inline expression). */
  text: string
  /** Named schemas that must be imported from `types/index`. */
  refs: string[]
}

export type OperationParam = {
  name: string
  required: boolean
  type: TypeReference
  /**
   * Array query value written as one comma-separated value (`ids=1,2`).
   * Absent for scalars and for arrays sent as repeated keys.
   */
  commaSeparated?: boolean
}

export type RequestBodyEncoding = 'json' | 'text' | 'binary' | 'form-data'

export type OperationRequestBody = {
  encoding: RequestBodyEncoding
  /** Media type without parameters, for example `text/plain`. */
  contentType: string
  type: TypeReference
  /**
   * Multipart array fields written as one comma-separated part (`ids=1,2`).
   * Absent unless the body is `form-data` and at least one array uses `explode: false`.
   */
  commaSeparatedFields?: string[]
}

/** How a success response is decoded. `empty` is `void`, including `204`. */
export type ResponseEncoding = 'json' | 'text' | 'binary' | 'empty'

export type ServiceOperation = {
  method: HttpMethod
  path: string
  domain: string
  methodName: string
  summary?: string
  pathParams: OperationParam[]
  queryParams: OperationParam[]
  body: OperationRequestBody | undefined
  response: TypeReference
  /** Decoders the success statuses of this operation can produce, in status order. */
  responseEncodings: ResponseEncoding[]
}
