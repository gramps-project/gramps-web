import {describe, it, expect} from 'vitest'
import {
  addNameFormat,
  isValidNameFormat,
  supportsNameFormat,
} from '../../src/nameFormat.js'

describe('isValidNameFormat', () => {
  it('accepts Gramps format strings understood by the backend', () => {
    expect(isValidNameFormat('%f %y %l')).toBe(true)
    expect(isValidNameFormat('%l, %f %s')).toBe(true)
  })

  it('rejects empty, overlong and unsafe formats', () => {
    expect(isValidNameFormat('')).toBe(false)
    expect(isValidNameFormat('%f %l%')).toBe(false)
    expect(isValidNameFormat("%f,'@'%l")).toBe(false)
    expect(isValidNameFormat('SURNAME GIVEN')).toBe(false)
    expect(isValidNameFormat('x'.repeat(101))).toBe(false)
  })
})

describe('supportsNameFormat', () => {
  it('matches the people, families and events endpoints', () => {
    expect(supportsNameFormat('/api/people/?profile=self')).toBe(true)
    expect(supportsNameFormat('/api/people/abc123?profile=all')).toBe(true)
    expect(supportsNameFormat('/api/families/')).toBe(true)
    expect(supportsNameFormat('/api/families/abc123?profile=all')).toBe(true)
    expect(supportsNameFormat('/api/events/?profile=self')).toBe(true)
    expect(supportsNameFormat('/api/events/abc123')).toBe(true)
  })

  it('does not match endpoints that reject or ignore the parameter', () => {
    expect(supportsNameFormat('/api/search/?query=foo')).toBe(false)
    expect(supportsNameFormat('/api/timeline/?profile=all')).toBe(false)
    expect(supportsNameFormat('/api/anniversaries/')).toBe(false)
  })

  it('does not match sub-resources of the object endpoints', () => {
    expect(supportsNameFormat('/api/people/abc123/dna/matches')).toBe(false)
    expect(supportsNameFormat('/api/people/abc123/alive/dates')).toBe(false)
    expect(supportsNameFormat('/api/people/abc123/timeline')).toBe(false)
  })

  it('does not match unrelated endpoints or lookalike prefixes', () => {
    expect(supportsNameFormat('/api/media/')).toBe(false)
    expect(supportsNameFormat('/api/peopleextra/')).toBe(false)
    expect(supportsNameFormat('/api/users/-/')).toBe(false)
  })
})

describe('addNameFormat', () => {
  it('adds the name_format query parameter', () => {
    expect(addNameFormat('/api/people/?profile=all', '%f %y %l')).toBe(
      '/api/people/?profile=all&name_format=%25f+%25y+%25l'
    )
  })

  it('adds a query string when the endpoint has none', () => {
    expect(addNameFormat('/api/people/', '%f %l')).toBe(
      '/api/people/?name_format=%25f+%25l'
    )
  })

  it('keeps an existing name_format parameter', () => {
    expect(
      addNameFormat('/api/people/?name_format=%25l+%25f', '%f %y %l')
    ).toBe('/api/people/?name_format=%25l+%25f')
  })

  it('leaves other endpoints and empty formats untouched', () => {
    expect(addNameFormat('/api/media/', '%f %l')).toBe('/api/media/')
    expect(addNameFormat('/api/search/?query=foo', '%f %l')).toBe(
      '/api/search/?query=foo'
    )
    expect(addNameFormat('/api/people/abc/dna/matches', '%f %l')).toBe(
      '/api/people/abc/dna/matches'
    )
    expect(addNameFormat('/api/people/', '')).toBe('/api/people/')
  })
})
