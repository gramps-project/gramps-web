import {describe, it, expect} from 'vitest'
import {
  DATE_FORMAT_OPTIONS,
  getDateFormat,
  getDateYear,
  supportsDateFormat,
  toDate,
  withDateFormat,
} from '../../src/date.js'

describe('toDate', () => {
  it('formats a normal date', () => {
    expect(toDate([15, 6, 1985])).to.equal('1985-6-15')
  })

  it('formats day/month zero (year only)', () => {
    expect(toDate([0, 0, 1900])).to.equal('1900-0-0')
  })

  it('returns empty string for undefined', () => {
    expect(toDate(undefined)).to.equal('')
  })

  it('returns empty string for null', () => {
    expect(toDate(null)).to.equal('')
  })

  it('returns empty string for empty array', () => {
    expect(toDate([])).to.equal('undefined-undefined-undefined')
  })
})

describe('getDateFormat', () => {
  it('uses the German default only when it is available for that locale', () => {
    const germanOptions = [...DATE_FORMAT_OPTIONS, {format: 6, label: 'German'}]
    expect(getDateFormat({lang: 'de'}, germanOptions)).to.equal(6)
    expect(getDateFormat({lang: 'de_AT'}, germanOptions)).to.equal(6)
    expect(getDateFormat({lang: 'de'}, DATE_FORMAT_OPTIONS)).to.equal(null)
  })

  it('respects a saved format or server-default choice', () => {
    const options = [
      ...DATE_FORMAT_OPTIONS,
      {format: 2, label: 'locale format'},
    ]
    expect(getDateFormat({lang: 'de', dateFormat: 2}, options)).to.equal(2)
    expect(getDateFormat({lang: 'de', dateFormat: null}, options)).to.equal(
      null
    )
  })

  it('ignores a saved format not supported by the effective locale', () => {
    const swedishOptions = [
      ...DATE_FORMAT_OPTIONS,
      {format: 3, label: 'locale format'},
    ]
    expect(getDateFormat({lang: 'sv', dateFormat: 4}, swedishOptions)).to.equal(
      null
    )
    expect(getDateFormat({lang: 'de', dateFormat: 6}, swedishOptions)).to.equal(
      null
    )
  })
})

describe('supportsDateFormat', () => {
  it('validates indices against the provided locale options', () => {
    const options = [
      ...DATE_FORMAT_OPTIONS,
      {format: 1, label: 'locale format'},
    ]
    expect(supportsDateFormat(1, options)).to.be.true
    expect(supportsDateFormat(4, options)).to.be.false
    expect(supportsDateFormat(7, options)).to.be.false
  })
})

describe('getDateYear', () => {
  it('extracts years from display dates regardless of their position', () => {
    expect(getDateYear('1946-04-22')).to.equal('1946')
    expect(getDateYear('22.04.1946')).to.equal('1946')
    expect(getDateYear('April 22, 1946')).to.equal('1946')
    expect(getDateYear('no date')).to.equal('')
  })

  it('prefers the year from a structured Gramps date', () => {
    expect(getDateYear({dateval: [22, 4, 1946, false]})).to.equal('1946')
    expect(getDateYear({date: {dateval: [0, 0, 0, false]}})).to.equal('')
    expect(
      getDateYear({
        dateval: [22, 4, 1946, false],
        date: '22.04.1947',
      })
    ).to.equal('1946')
    expect(getDateYear({date: '22.04.1946'})).to.equal('1946')
  })
})

describe('withDateFormat', () => {
  it('adds the German format to endpoints with localized date profiles', () => {
    const format = getDateFormat({lang: 'de'}, [
      ...DATE_FORMAT_OPTIONS,
      {format: 6, label: 'German format'},
    ])
    expect(withDateFormat('/api/people/?profile=all', format, 'de')).to.equal(
      '/api/people/?profile=all&locale=de&date_format=6'
    )
  })

  it('adds the format to timeline and search endpoints', () => {
    expect(withDateFormat('/api/people/handle/timeline?locale=de', 6)).to.equal(
      '/api/people/handle/timeline?locale=de&date_format=6'
    )
    expect(withDateFormat('/api/search/?query=smith', 6)).to.equal(
      '/api/search/?query=smith&date_format=6'
    )
  })

  it('does not alter endpoints that do not support date formatting', () => {
    expect(withDateFormat('/api/people/handle/dna/matches', 6)).to.equal(
      '/api/people/handle/dna/matches'
    )
    expect(withDateFormat('/api/places/coordinates/', 6)).to.equal(
      '/api/places/coordinates/'
    )
    expect(withDateFormat('/api/metadata/', 6)).to.equal('/api/metadata/')
  })

  it('leaves invalid or unset formats unchanged', () => {
    expect(withDateFormat('/api/people/', null)).to.equal('/api/people/')
    expect(withDateFormat('/api/people/', -1)).to.equal('/api/people/')
  })

  it('uses the selected locale when the endpoint does not include one', () => {
    expect(withDateFormat('/api/people/?profile=all', null, 'de')).to.equal(
      '/api/people/?profile=all&locale=de'
    )
  })
})
