/**
 * Shared banner for every generated file. `generatedAt` is fixed for one codegen run.
 */
export function renderGeneratedFileHeader(generatedAt: Date): string {
  return `/** Auto-generated — do not edit by hand. Generated at ${generatedAt.toISOString()}. */`
}
