// Names of people and families as shown in the interface.
//
// A person's name comes from the name parts of their profile, which the
// backend fills in, or else from the primary name of the person object.

const MISSING = '…'

// The surnames of a Gramps name, each with its prefix and connector
function surnameText(surnames) {
  return surnames
    .map(surname =>
      [surname?.prefix, surname?.surname, surname?.connector]
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean)
    .join(' ')
}

export function groupPatronymics() {
  return globalThis.grampsjsConfig?.groupPatronymicsWithGivenName === true
}

// Use only explicit Gramps origin types. Never infer name parts from spelling.
function groupedParts(name) {
  if (!groupPatronymics()) return undefined
  const parents = []
  const family = []
  for (const part of name?.surname_list ?? []) {
    const origin = part.origintype
    if (origin === 'Patronymic' || origin === 'Matronymic') {
      parents.push(part)
    } else {
      family.push(part)
    }
  }
  const patronymic = surnameText(parents)
  if (!patronymic) return undefined
  return {
    name_given: [name.first_name, patronymic].filter(Boolean).join(' '),
    name_surname: surnameText(family),
  }
}

// A display-only profile for views that lay out the two fields separately.
export function displayProfile(person) {
  const profile = person?.profile
  const parts = profile && groupedParts(person.primary_name)
  return parts ? {...profile, ...parts} : profile
}

// "Given Surname Suffix", or "Surname, Given Suffix" with `surnameFirst`. A
// missing given name or surname is shown as an ellipsis, and a name without
// any of the three is `unnamed`.
function formatParts(
  {given, surname, suffix},
  {surnameFirst = false, unnamed = MISSING} = {}
) {
  if (!given && !surname && !suffix) {
    return unnamed
  }
  const parts = surnameFirst
    ? [`${surname || MISSING},`, given || MISSING, suffix]
    : [given || MISSING, surname || MISSING, suffix]
  return parts.filter(Boolean).join(' ')
}

// The name of a Gramps name object, e.g. one of a person's alternate names
export function nameText(name, options) {
  const parts = groupedParts(name)
  return formatParts(
    {
      given: parts?.name_given ?? name?.first_name,
      surname: parts?.name_surname ?? surnameText(name?.surname_list ?? []),
      suffix: name?.suffix,
    },
    options
  )
}

// The name of a person profile
export function personProfileName(profile, options) {
  return formatParts(
    {
      given: profile?.name_given,
      surname: profile?.name_surname,
      suffix: profile?.name_suffix,
    },
    options
  )
}

// The name of a person object, from its profile if it was fetched with one
export function personName(person, options) {
  return person?.profile
    ? personProfileName(displayProfile(person), options)
    : nameText(person?.primary_name, options)
}

// The names of the parents of a family profile, empty if it has neither
export function familyProfileName(familyProfile) {
  if (!familyProfile?.father && !familyProfile?.mother) {
    return ''
  }
  return `${personProfileName(familyProfile.father)} & ${personProfileName(
    familyProfile.mother
  )}`
}
