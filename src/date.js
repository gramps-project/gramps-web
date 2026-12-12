/*
Date utility functions
*/

export const DATE_FORMAT_API_MIN_VERSION = [3, 26, 0]
export const DATE_FORMATS_ENDPOINT_MIN_VERSION = [3, 27, 0]

export const DATE_FORMAT_OPTIONS = [{format: 0, label: 'YYYY-MM-DD (ISO)'}]

export function supportsDateFormat(format, options = DATE_FORMAT_OPTIONS) {
  return (
    Number.isInteger(format) &&
    format >= 0 &&
    options.some(option => option.format === format)
  )
}

// eslint-disable-next-line class-methods-use-this
export function toDate(dateVal) {
  try {
    return `${dateVal[2]}-${dateVal[1]}-${dateVal[0]}`
  } catch {
    return ''
  }
}

export function getDateFormat(settings = {}, options = DATE_FORMAT_OPTIONS) {
  if ('dateFormat' in settings) {
    return supportsDateFormat(settings.dateFormat, options)
      ? settings.dateFormat
      : null
  }
  const defaultFormat = /^de(?:[_-]|$)/.test(settings.lang || '') ? 6 : null
  return supportsDateFormat(defaultFormat, options) ? defaultFormat : null
}

export function getDateYear(date) {
  const dateval = date?.dateval ?? date?.date?.dateval
  const structuredYear = dateval?.[2]
  if (Number.isInteger(structuredYear) && structuredYear !== 0) {
    return `${structuredYear}`
  }

  const dateString = typeof date === 'string' ? date : date?.date
  if (typeof dateString !== 'string') {
    return ''
  }
  const match = dateString.match(/(?:^|\D)(\d{4})(?!\d)/)
  return match?.[1] || ''
}

export function withDateFormat(endpoint, dateFormat, lang) {
  const [path] = endpoint.split('?')
  const objectEndpoint =
    path !== '/api/places/coordinates/' &&
    /^\/api\/(?:people|families|events|places|sources|citations|repositories|notes|media)\/?(?:[^/?]+)?\/?$/.test(
      path
    )
  const dateEndpoint =
    objectEndpoint ||
    path === '/api/search/' ||
    /^\/api\/people\/(?:[^/]+\/)?timeline$/.test(path) ||
    /^\/api\/families\/[^/]+\/timeline$/.test(path) ||
    /^\/api\/people\/[^/]+\/alive\/dates$/.test(path)

  if (!dateEndpoint) {
    return endpoint
  }

  const additions = []
  if (lang && !/[?&]locale=/.test(endpoint)) {
    additions.push(`locale=${encodeURIComponent(lang)}`)
  }
  if (
    Number.isInteger(dateFormat) &&
    dateFormat >= 0 &&
    !/[?&]date_format=/.test(endpoint)
  ) {
    additions.push(`date_format=${dateFormat}`)
  }
  if (!additions.length) {
    return endpoint
  }
  return `${endpoint}${endpoint.includes('?') ? '&' : '?'}${additions.join(
    '&'
  )}`
}
