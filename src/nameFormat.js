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

// Gramps' standard name formats (gramps.gen.display.name.STANDARD_FORMATS).
// The API lists only the formats stored in the tree, which are usually none,
// so the standard ones are offered here as well. The empty default format is
// the "Default" option of the select.
export const BUILTIN_NAME_FORMATS = [
  {name: 'Surname, Given Suffix', format: '%l, %f %s'},
  {name: 'Given', format: '%f'},
  {name: 'Given Surname Suffix', format: '%f %l %s'},
  {
    name: 'Main Surnames, Given Patronymic Suffix Prefix',
    format: '%1m %2m %o, %f %1y %s %0m',
  },
]

// GET endpoints that accept the `name_format` query parameter: the Gramps
// object and objects resources. Sub-resources (e.g. /people/<handle>/dna/...)
// take their own arguments and reject it, so only the resource itself and a
// single handle may follow. /api/search and /api/timeline return profiles as
// well, but their query arguments do not declare `name_format`.
const NAME_FORMAT_ENDPOINT_REGEXP =
  /^\/api\/(people|families|events)(\/[^/]+)?\/?$/

export function supportsNameFormat(endpoint) {
  const path = endpoint.split('?')[0]
  return NAME_FORMAT_ENDPOINT_REGEXP.test(path)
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
