/** Values allowed in template context (scalars, objects, lists). */
export type TemplateValue = string | boolean | TemplateContext | TemplateValue[]

export type TemplateContext = {
  [key: string]: TemplateValue
}
