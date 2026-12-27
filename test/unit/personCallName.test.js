import {describe, it, expect} from 'vitest'
import {GrampsjsPerson} from '../../src/components/GrampsjsPerson.js'

const callNameIndex = (fullName, given, call, surname = '') =>
  GrampsjsPerson.prototype._callNameIndex(fullName, given, call, surname)

describe('Call name position in the person display name', () => {
  it('finds the call name inside the given name', () => {
    expect(callNameIndex('Johnathan Smith', 'Johnathan', 'John', 'Smith')).toBe(
      0
    )
    expect(
      callNameIndex('Smith, Johnathan', 'Johnathan', 'John', 'Smith')
    ).toBe(7)
  })

  it('finds the given name next to the surname, not inside it', () => {
    expect(
      callNameIndex('Johnson, John Paul', 'John Paul', 'John', 'Johnson')
    ).toBe(9)
    expect(callNameIndex('Paul Johnson', 'Paul', 'Pa', 'Johnson')).toBe(0)
  })

  it('does not highlight a given name that only occurs inside the surname', () => {
    expect(callNameIndex('Johnson', 'John', 'Joh', 'Johnson')).toBe(-1)
  })

  it('returns -1 when the given name or the call name is missing', () => {
    expect(callNameIndex('John Smith', 'John', '')).toBe(-1)
    expect(callNameIndex('Smith', 'John', 'Joh', 'Smith')).toBe(-1)
  })
})
