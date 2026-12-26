/*
Grouping of media objects into virtual folders by source, person, place, date
or tag.

Media are often scans of records, attached to citations rather than to people.
The folders therefore also follow the links of each media object:

- source: media -> (citation ->) source
- person: media -> (citation ->) (event ->) (family ->) person
- place: media -> (citation -> event ->) place, taken up to the city, town or
  village it is in, so that a street counts as its village
- date: the century of the media object, or of its events if it has no date
- tag: the tags of the media object

A media object is in every folder it reaches, or in a last one for the rest.
All functions here are pure, the view fetches the data.
*/

export const NO_GROUPING = 'none'

// The groupings with their label and the label of the folder for the rest
export const MEDIA_GROUPINGS = {
  source: {label: 'Source', rest: 'Without source'},
  person: {label: 'Person', rest: 'Without person'},
  place: {label: 'Place', rest: 'Without place'},
  date: {label: 'Date', rest: 'Without date'},
  tag: {label: 'Tag', rest: 'Without tag'},
  [NO_GROUPING]: {label: 'None'},
}

// Key of the folder for the rest
export const REST_KEY = '_rest'

// Gramps types of places that are part of a settlement
const PARTS_OF_SETTLEMENTS = new Set([
  'Address',
  'Borough',
  'Building',
  'District',
  'Farm',
  'Neighborhood',
  'Number',
  'Street',
])

const hasAny = (...names) =>
  encodeURIComponent(
    JSON.stringify({
      function: 'or',
      rules: names.map(name => ({name, values: ['0', 'greater than']})),
    })
  )

// The requests for the objects that `groupBy` needs besides the media, by
// name. They don't depend on the filters of the media.
export function groupDataRequests(groupBy, lang) {
  // the tags come with the media
  if (!(groupBy in MEDIA_GROUPINGS) || [NO_GROUPING, 'tag'].includes(groupBy)) {
    return {}
  }
  const linked = 'backlinks=true&profile=self'
  const requests = {
    citations: `/api/citations/?locale=${lang}&${linked}&keys=handle,source_handle,backlinks,profile&rules=${hasAny(
      'HasGallery'
    )}`,
    events: `/api/events/?locale=${lang}&${linked}&keys=handle,place,date,backlinks,profile&rules=${hasAny(
      'HasGallery',
      'HasSourceCount'
    )}`,
  }
  if (groupBy === 'source') {
    requests.sources = `/api/sources/?keys=handle,title,gramps_id&rules=${hasAny(
      'HasGallery'
    )}`
  }
  if (groupBy === 'person') {
    requests.families = '/api/families/?keys=handle,father_handle,mother_handle'
    requests.people = `/api/people/?locale=${lang}&profile=self&keys=handle,gramps_id,profile`
  }
  if (groupBy === 'place') {
    requests.places = '/api/places/?keys=handle,place_type,placeref_list,name'
  }
  return requests
}

const unique = values => [...new Set(values.filter(Boolean))]

// Looks up the objects with the handles, leaving out missing ones
const lookUp = (map, handles) =>
  unique(handles ?? [])
    .map(handle => map.get(handle))
    .filter(Boolean)

const byHandle = (objects = []) =>
  new Map(objects.map(object => [object.handle, object]))

// The year of a Gramps date in the Gregorian calendar, or 0. `sortval` is the
// Julian day number, whatever calendar the date is entered in.
export function yearOfDate(date) {
  if (!date?.sortval) {
    return 0
  }
  const a = date.sortval + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d) / 4)
  const m = Math.floor((5 * e + 2) / 153)
  return Math.max(100 * b + d - 4800 + Math.floor(m / 10), 0)
}

// "Garner, Anne (1850–1912)"
function personLabel({profile, gramps_id: grampsId}) {
  const name = (profile?.name_display ?? '').replace(/^[\s,]+|[\s,]+$/g, '')
  const [birth, death] = [profile?.birth, profile?.death].map(
    event => event?.date?.match(/\d{3,4}/)?.[0] ?? ''
  )
  return `${name || grampsId}${birth || death ? ` (${birth}–${death})` : ''}`
}

function eventLabel({profile}) {
  const {summary = '', date} = profile ?? {}
  return date ? `${summary} (${date})` : summary
}

// The place itself, or the first enclosing one that is not part of a
// settlement
function settlementOf(place, places) {
  const seen = new Set()
  let current = place
  while (current && !seen.has(current)) {
    if (!PARTS_OF_SETTLEMENTS.has(current.place_type)) {
      return current
    }
    seen.add(current)
    current = places.get(current.placeref_list?.[0]?.ref)
  }
  return place
}

const century = year => {
  const start = Math.floor(year / 100) * 100
  return {key: `${start}`, title: `${start}–${start + 99}`}
}

// The ways a media object is linked to other objects: itself, with the events
// it is attached to, and each of its citations with theirs
function linksOf(media, data) {
  return [
    {
      links: media.backlinks ?? {},
      citation: null,
      tags: media.extended?.tags ?? [],
    },
    ...lookUp(data.citations, media.backlinks?.citation).map(citation => ({
      links: citation.backlinks ?? {},
      citation,
    })),
  ].map(link => ({...link, events: lookUp(data.events, link.links.event)}))
}

// Functions returning the folders {key, title} a link leads to
const TARGETS = {
  source: ({links, citation}, data) =>
    citation
      ? [
          {
            key: citation.source_handle,
            title:
              citation.profile?.source?.title ||
              citation.profile?.source?.gramps_id ||
              '',
          },
        ]
      : lookUp(data.sources, links.source).map(source => ({
          key: source.handle,
          title: source.title || source.gramps_id,
        })),
  person: ({links, events}, data) => {
    const all = [links, ...events.map(event => event.backlinks ?? {})]
    const families = all.flatMap(({family}) => lookUp(data.families, family))
    return lookUp(data.people, [
      ...all.flatMap(({person}) => person ?? []),
      ...families.flatMap(f => [f.father_handle, f.mother_handle]),
    ]).map(person => ({key: person.handle, title: personLabel(person)}))
  },
  place: ({links, events}, data) =>
    lookUp(data.places, [
      ...(links.place ?? []),
      ...events.map(event => event.place),
    ]).map(place => {
      const {handle, name} = settlementOf(place, data.places)
      return {key: handle, title: name?.value || ''}
    }),
  date: ({events}) =>
    events
      .map(event => yearOfDate(event.date))
      .filter(Boolean)
      .map(century),
  tag: ({citation, tags}) =>
    citation ? [] : tags.map(({handle, name}) => ({key: handle, title: name})),
}

// What to show below a media object: the page and event for media that are
// cited, otherwise its own description
function captionOf(media, groupBy, {citation, events}) {
  const event = events[0] ? eventLabel(events[0]) : ''
  const {page = '', source} = citation?.profile ?? {}
  const own = media.desc || media.gramps_id || ''
  if (!citation) {
    return {caption: own, detail: event || media.profile?.date || ''}
  }
  if (groupBy === 'person') {
    return {caption: source?.title || own, detail: page}
  }
  if (groupBy === 'place') {
    return {caption: event || own, detail: source?.title || ''}
  }
  return {caption: page || own, detail: event}
}

/*
Groups the media into a sorted list of folders `{key, title, items, cover}`.
`items` are `{media, caption, detail}` in the order of `mediaList`, `cover` is
the media to preview, those linked directly first. `data` holds the lists
fetched with `groupDataRequests`. The title of the folder for the rest is
untranslated.
*/
export function groupMedia(groupBy, mediaList, data = {}) {
  const maps = Object.fromEntries(
    ['citations', 'events', 'sources', 'families', 'people', 'places'].map(
      name => [name, byHandle(data[name])]
    )
  )
  const folders = new Map()
  const add = ({key, title}, media, link) => {
    if (!folders.has(key)) {
      folders.set(key, {key, title, items: new Map()})
    }
    const {items} = folders.get(key)
    if (!items.has(media.handle)) {
      items.set(media.handle, {
        media,
        direct: !link.citation,
        ...captionOf(media, groupBy, link),
      })
    }
  }
  const rest = {key: REST_KEY, title: MEDIA_GROUPINGS[groupBy].rest}
  for (const media of mediaList) {
    const links = linksOf(media, maps)
    const ownYear = groupBy === 'date' ? yearOfDate(media.date) : 0
    const targets = ownYear
      ? [[century(ownYear), links[0]]]
      : links.flatMap(link =>
          TARGETS[groupBy](link, maps).map(target => [target, link])
        )
    if (targets.length === 0) {
      targets.push([rest, links[0]])
    }
    targets.forEach(([target, link]) => add(target, media, link))
  }
  return [...folders.values()]
    .map(({items, ...folder}) => {
      const list = [...items.values()]
      const cover = [
        ...list.filter(item => item.direct),
        ...list.filter(item => !item.direct),
      ].map(item => item.media)
      return {
        ...folder,
        items: list.map(({direct, ...item}) => item),
        cover: cover.slice(0, 4),
      }
    })
    .sort(
      (a, b) =>
        (a.key === REST_KEY) - (b.key === REST_KEY) ||
        a.title.localeCompare(b.title, undefined, {
          numeric: true,
          sensitivity: 'base',
        })
    )
}
