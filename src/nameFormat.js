// Validation and transport of the custom Gramps name format.
//
// The format string syntax is Gramps's own; the pattern below mirrors the
// backend's `NAME_FORMAT_REGEXP` so a format rejected there is never stored
// in the local settings and sent with every request.

export const NAME_FORMAT_REGEXP =
  /^(%[%tTfFlLcCxXiImMyYoOrRpPqQsSnNgG]|%[0-2][mMyY]|[ ",.:;[\](){}&@\-/\u060C])*$/

const NAME_FORMAT_MAX_LENGTH = 100

export function isValidNameFormat(format) {
  return (
    typeof format === 'string' &&
    format.length > 0 &&
    format.length <= NAME_FORMAT_MAX_LENGTH &&
    NAME_FORMAT_REGEXP.test(format)
  )
}

// Endpoints whose responses contain profiles or other server-formatted names
const NAME_FORMAT_ENDPOINTS = [
  '/api/people',
  '/api/families',
  '/api/events',
  '/api/search',
  '/api/timeline',
  '/api/anniversaries',
]

export function supportsNameFormat(endpoint) {
  const path = endpoint.split('?')[0]
  return NAME_FORMAT_ENDPOINTS.some(
    prefix => path === prefix || path.startsWith(`${prefix}/`)
  )
}

export function addNameFormat(endpoint, format) {
  if (!format || !supportsNameFormat(endpoint)) {
    return endpoint
  }
  const [path, query = ''] = endpoint.split('?')
  const params = new URLSearchParams(query)
  if (!params.has('name_format')) {
    params.set('name_format', format)
  }
  return `${path}?${params.toString()}`
}
