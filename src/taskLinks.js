/*
The objects linked to a task: those its description links to, and those
that point back to it, through a citation of the task or a link in a note.
Each is {objectType, grampsId, label}.
*/

import {personName} from './personName.js'

// the object types that have a page
export const LINKABLE_TYPES = [
  'person',
  'family',
  'event',
  'place',
  'source',
  'citation',
  'repository',
  'note',
  'media',
]

const ANCHOR = /<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '}

// the text of an HTML fragment, without its tags
export function htmlText(fragment) {
  return fragment
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name) => {
      if (name[0] === '#') {
        const code =
          name[1].toLowerCase() === 'x'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10)
        return String.fromCodePoint(code)
      }
      return ENTITIES[name.toLowerCase()] ?? entity
    })
    .replace(/\s+/g, ' ')
    .trim()
}

// {objectType, grampsId} of a link to an object's page, such as
// "/person/I0001" or "https://example.org/person/I0001", or null
export function parseObjectPath(href) {
  let path = href ?? ''
  try {
    path = new URL(path, 'http://x').pathname
  } catch {
    return null
  }
  const match = /^\/([a-z]+)\/([^/]+)\/?$/.exec(path)
  if (!match || !LINKABLE_TYPES.includes(match[1])) {
    return null
  }
  return {objectType: match[1], grampsId: decodeURIComponent(match[2])}
}

// Adds the links to `links` that are not in it yet; the first label wins
function addLinks(links, more) {
  for (const link of more) {
    if (
      !links.some(
        l => l.objectType === link.objectType && l.grampsId === link.grampsId
      )
    ) {
      links.push(link)
    }
  }
  return links
}

/**
 * The objects that a note links to, from its HTML with links to object
 * pages. The backend writes the note's link tags as such links when asked
 * for HTML with the link format "/{obj_class}/{gramps_id}", for links stored
 * as gramps://Person/handle/... as well as for "/person/I0001". Links to
 * objects that don't exist any more, and links elsewhere, are left out. Each
 * object is listed once, labelled by the text of its first link.
 */
export function noteLinks(html) {
  const links = []
  for (const [, href, inner] of (html ?? '').matchAll(ANCHOR)) {
    const parsed = parseObjectPath(href.replace(/&amp;/g, '&'))
    if (parsed) {
      addLinks(links, [{...parsed, label: htmlText(inner)}])
    }
  }
  return links
}

function typeName(type) {
  if (typeof type === 'string') {
    return type
  }
  return type?.string ?? ''
}

// the first line of a text, shortened to `max` characters
function firstLine(text, max = 80) {
  const line =
    (text ?? '')
      .split('\n')
      .find(l => l.trim())
      ?.trim() ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

// A short label of a raw object of the type, or '' for one without
export function objectLabel(objectType, obj) {
  switch (objectType) {
    case 'person':
      return personName(obj)
    case 'event':
      return [typeName(obj?.type), obj?.description].filter(Boolean).join(': ')
    case 'place':
      return obj?.name?.value || obj?.title || ''
    case 'source':
      return obj?.title ?? ''
    case 'citation':
      return obj?.page ?? ''
    case 'repository':
      return obj?.name ?? ''
    case 'note':
      return firstLine(obj?.text?.string)
    case 'media':
      return obj?.desc ?? ''
    default:
      return ''
  }
}

// The objects of a `backlinks` extension, {type: [raw object]}, as links
export function backlinkLinks(backlinks, {skip = []} = {}) {
  const links = []
  for (const objectType of LINKABLE_TYPES) {
    if (skip.includes(objectType)) {
      continue
    }
    for (const obj of backlinks?.[objectType] ?? []) {
      if (obj?.gramps_id) {
        addLinks(links, [
          {
            objectType,
            grampsId: obj.gramps_id,
            label: objectLabel(objectType, obj),
          },
        ])
      }
    }
  }
  return links
}

/**
 * The objects that cite the task, from its citations with their own
 * backlinks extended. A citation that nothing refers to is listed itself.
 */
export function citingLinks(citations) {
  const links = []
  for (const citation of citations ?? []) {
    const citing = backlinkLinks(citation?.extended?.backlinks)
    if (citing.length > 0) {
      addLinks(links, citing)
    } else if (citation?.gramps_id) {
      addLinks(links, [
        {
          objectType: 'citation',
          grampsId: citation.gramps_id,
          label: objectLabel('citation', citation),
        },
      ])
    }
  }
  return links
}

// The URL that lists the citations of a source with the objects citing them
export function citationsUrl(grampsId) {
  const escaped = grampsId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const rules = {
    rules: [{name: 'RegExpSourceIdOf', values: [`^${escaped}$`], regex: true}],
  }
  return `/api/citations/?rules=${encodeURIComponent(
    JSON.stringify(rules)
  )}&backlinks=true&extend=backlinks`
}

// The task itself and its own notes, such as its description, as
// {objectType, grampsId}, which its links leave out
export function ownObjects(task) {
  const notes = (task?.extended?.notes ?? [])
    .filter(note => (task.note_list ?? []).includes(note?.handle))
    .map(note => note.gramps_id)
  return [
    ...(task?.gramps_id
      ? [{objectType: 'source', grampsId: task.gramps_id}]
      : []),
    ...notes.filter(Boolean).map(grampsId => ({objectType: 'note', grampsId})),
  ]
}

// All links of a task, those of its description first, each object once,
// without the objects of `own`, see ownObjects
export function taskLinks({
  description = [],
  backlinks = [],
  citing = [],
  own = [],
}) {
  const links = addLinks(addLinks(addLinks([], description), citing), backlinks)
  return links.filter(
    link =>
      !own.some(
        o => o.objectType === link.objectType && o.grampsId === link.grampsId
      )
  )
}
