import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { rewriteConflictingTypeText } from '../src/generate/services/aliasConflictingTypeName.ts'

describe('rewriteConflictingTypeText', () => {
  it('aliases a type name and leaves a string literal alone', () => {
    assert.equal(
      rewriteConflictingTypeText('Health', '{ label: "Health"; self: Health }', ['Health']),
      '{ label: "Health"; self: HealthType }',
    )
  })

  it('keeps an identifier that only shares a prefix', () => {
    assert.equal(
      rewriteConflictingTypeText('Health', 'HealthStatus | Health', ['Health']),
      'HealthStatus | HealthType',
    )
  })

  it('does not alias when the conflicting name is not referenced', () => {
    assert.equal(rewriteConflictingTypeText('Health', '"Health"', ['Pet']), '"Health"')
  })
})
