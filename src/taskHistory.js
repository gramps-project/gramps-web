/*
The history of a task from the change history of its source and of the note
with its description. Changes made in one transaction become one entry,
described in plain words, e.g. "set Priority from High to Medium".

The descriptions are translated with `_`, which takes a string with %s and
the values for it, like the `_` of the components.
*/

import {checklistItems} from './taskChecklist.js'
import {priorityLabel} from './taskConstants.js'

export const CHANGE_ADD = 0
export const CHANGE_UPDATE = 1
export const CHANGE_DELETE = 2

// the URL of an object's changes with the data before and after each
export function objectHistoryUrl(objClass, handle) {
  return `/api/transactions/history/objects/${objClass}/${handle}?old=1&new=1`
}

// keys that change with every edit or that the page doesn't show
const IGNORED_KEYS = new Set(['change', '_class', 'handle', 'gramps_id'])

function shorten(text, max = 60) {
  const t = (text ?? '').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

function attributeMap(obj) {
  const map = new Map()
  for (const att of obj?.attribute_list ?? []) {
    const type = typeof att.type === 'string' ? att.type : att.type?.string
    if (type) {
      map.set(type, att.value ?? '')
    }
  }
  return map
}

function attributeValue(type, value, _) {
  if (type === 'Priority') {
    const label = priorityLabel(value)
    return label ? _(label) : value
  }
  if (type === 'Status') {
    return _(value)
  }
  return value
}

function sameJson(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

function describeAttributes(old, now, _) {
  const before = attributeMap(old)
  const after = attributeMap(now)
  const parts = []
  for (const type of new Set([...before.keys(), ...after.keys()])) {
    const from = before.get(type) ?? ''
    const to = after.get(type) ?? ''
    if (from === to) {
      continue
    }
    const name = _(type)
    if (from && to) {
      parts.push(
        _(
          'set %s from %s to %s',
          name,
          attributeValue(type, from, _),
          attributeValue(type, to, _)
        )
      )
    } else if (to) {
      parts.push(_('set %s to %s', name, attributeValue(type, to, _)))
    } else {
      parts.push(_('removed %s', name))
    }
  }
  return parts
}

function describeTags(old, now, _, tagNames) {
  const before = old?.tag_list ?? []
  const after = now?.tag_list ?? []
  const added = after.filter(h => !before.includes(h))
  const removed = before.filter(h => !after.includes(h))
  if (added.length === 0 && removed.length === 0) {
    return []
  }
  if ([...added, ...removed].some(h => !tagNames[h])) {
    return [_('changed the tags')]
  }
  return [
    ...added.map(h => _('added the tag %s', tagNames[h])),
    ...removed.map(h => _('removed the tag %s', tagNames[h])),
  ]
}

function describeMedia(old, now, _) {
  const before = old?.media_list ?? []
  const after = now?.media_list ?? []
  if (sameJson(before, after)) {
    return []
  }
  if (after.length > before.length) {
    return [_('added an attachment')]
  }
  if (after.length < before.length) {
    return [_('removed an attachment')]
  }
  return [_('changed the attachments')]
}

/**
 * The parts of the description of a change of the task's source, e.g.
 * ["set Priority from High to Medium"]. `tagNames` maps tag handles to
 * names; tags without a name are described together.
 */
export function describeSourceChange(change, _, {tagNames = {}} = {}) {
  if (change?.trans_type === CHANGE_ADD) {
    return [_('created the task')]
  }
  if (change?.trans_type === CHANGE_DELETE) {
    return [_('deleted the task')]
  }
  const old = change?.old_data
  const now = change?.new_data
  if (!old || !now) {
    return [_('edited the task')]
  }
  const parts = []
  if (old.title !== now.title) {
    parts.push(_('renamed the task to “%s”', shorten(now.title)))
  }
  parts.push(...describeAttributes(old, now, _))
  parts.push(...describeTags(old, now, _, tagNames))
  if (!sameJson(old.note_list, now.note_list)) {
    parts.push(_('changed the notes'))
  }
  parts.push(...describeMedia(old, now, _))
  if (Boolean(old.private) !== Boolean(now.private)) {
    parts.push(
      now.private ? _('made the task private') : _('made the task public')
    )
  }
  const handled = new Set([
    'title',
    'attribute_list',
    'tag_list',
    'note_list',
    'media_list',
    'private',
  ])
  const other = Object.keys({...old, ...now}).some(
    key =>
      !handled.has(key) &&
      !IGNORED_KEYS.has(key) &&
      !sameJson(old[key], now[key])
  )
  if (parts.length === 0 || other) {
    parts.push(_('edited the task'))
  }
  return parts
}

/**
 * The parts of the description of a change of the description note: the
 * checklist items checked or unchecked, if only they changed, else that the
 * description was edited
 */
export function describeNoteChange(change, _) {
  if (change?.trans_type === CHANGE_ADD) {
    return [_('added the description')]
  }
  if (change?.trans_type === CHANGE_DELETE) {
    return [_('deleted the description')]
  }
  const before = change?.old_data?.text?.string
  const after = change?.new_data?.text?.string
  if (typeof before !== 'string' || typeof after !== 'string') {
    return [_('edited the description')]
  }
  if (before === after) {
    return sameJson(change.old_data?.text?.tags, change.new_data?.text?.tags)
      ? []
      : [_('edited the description')]
  }
  const oldItems = checklistItems(before)
  const newItems = checklistItems(after)
  const toggled = newItems.filter(
    (item, i) => oldItems[i] && oldItems[i].checked !== item.checked
  )
  // only the marks changed if the texts are the same once they are unified
  const unmark = (string, items) => {
    let s = string
    for (const {offset} of items) {
      s = `${s.slice(0, offset + 1)} ${s.slice(offset + 2)}`
    }
    return s
  }
  if (
    toggled.length > 0 &&
    oldItems.length === newItems.length &&
    unmark(before, oldItems) === unmark(after, newItems)
  ) {
    return toggled.map(item =>
      item.checked
        ? _('checked “%s”', shorten(item.text))
        : _('unchecked “%s”', shorten(item.text))
    )
  }
  return [_('edited the description')]
}

function userOf(change) {
  const user = change?.connection?.user
  return user?.name ? {name: user.name, full_name: user.full_name ?? ''} : null
}

function changeTime(change) {
  return change?.timestamp ?? change?.connection?.timestamp ?? 0
}

/**
 * The entries of the history, oldest first, as {id, timestamp, user, text,
 * created}: `user` is {name, full_name} or null if unknown (e.g. a change
 * from Gramps desktop), and `created` marks the entry that added the task.
 * A note added in the transaction that added the task is not mentioned.
 */
export function taskHistory(
  {sourceChanges = [], noteChanges = []},
  _,
  {tagNames = {}} = {}
) {
  const entries = new Map()
  const entryOf = change => {
    const id = change.transaction_id ?? `${change.obj_class}-${change.id}`
    if (!entries.has(id)) {
      entries.set(id, {
        id,
        timestamp: changeTime(change),
        user: userOf(change),
        parts: [],
        created: false,
      })
    }
    return entries.get(id)
  }
  for (const change of sourceChanges ?? []) {
    const entry = entryOf(change)
    entry.created = entry.created || change.trans_type === CHANGE_ADD
    entry.parts.push(...describeSourceChange(change, _, {tagNames}))
  }
  for (const change of noteChanges ?? []) {
    const entry = entryOf(change)
    entry.noteParts = [
      ...(entry.noteParts ?? []),
      ...describeNoteChange(change, _),
    ]
  }
  return [...entries.values()]
    .map(({noteParts = [], parts, ...entry}) => {
      const all = entry.created ? parts : [...parts, ...noteParts]
      return {...entry, text: [...new Set(all)].join(', ')}
    })
    .filter(entry => entry.text)
    .sort((a, b) => a.timestamp - b.timestamp)
}

// the newest entry of the history, or null
export function lastHistoryEntry(history) {
  return history.length > 0 ? history[history.length - 1] : null
}

// the name of a history user to show
export function userDisplayName(user) {
  return user?.full_name || user?.name || ''
}
