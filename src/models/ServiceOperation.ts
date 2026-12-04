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
}

export type ServiceOperation = {
  method: HttpMethod
  path: string
  domain: string
  methodName: string
  summary?: string
  pathParams: OperationParam[]
  queryParams: OperationParam[]
  body: TypeReference | undefined
  response: TypeReference
}
