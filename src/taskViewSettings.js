/*
Settings of the task list stored on this device, per tree.

`localStorage` holds `{[treeId]: settings}` under `grampsjs_task_view`, with
the settings `{view, hideDone, hideDoneDays, collapsed}`: the view, 'list'
or 'board', whether done tasks are hidden after the given number of days,
and the groups collapsed in the list, as `<grouping>:<group>`, e.g.
`status:Open` or `priority:High`.
*/

import {getTreeId} from './api.js'
import {HIDE_DONE_DAYS} from './taskBoard.js'

const STORAGE_KEY = 'grampsjs_task_view'

export const DEFAULT_TASK_VIEW_SETTINGS = {
  view: 'list',
  hideDone: true,
  hideDoneDays: 14,
  collapsed: [],
}

function treeKey() {
  return getTreeId() || 'unknown'
}

function readAll() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return data !== null && typeof data === 'object' && !Array.isArray(data)
      ? data
      : {}
  } catch (_) {
    return {}
  }
}

// The settings of the current tree; invalid stored values give the default
export function loadTaskViewSettings() {
  const stored = readAll()[treeKey()] ?? {}
  const defaults = DEFAULT_TASK_VIEW_SETTINGS
  return {
    view: ['list', 'board'].includes(stored.view) ? stored.view : defaults.view,
    hideDone:
      typeof stored.hideDone === 'boolean'
        ? stored.hideDone
        : defaults.hideDone,
    hideDoneDays: HIDE_DONE_DAYS.includes(stored.hideDoneDays)
      ? stored.hideDoneDays
      : defaults.hideDoneDays,
    collapsed:
      Array.isArray(stored.collapsed) &&
      stored.collapsed.every(key => typeof key === 'string')
        ? stored.collapsed
        : defaults.collapsed,
  }
}

// Stores the settings of the current tree and returns whether that worked
export function saveTaskViewSettings(settings) {
  try {
    const data = readAll()
    data[treeKey()] = settings
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch (_) {
    return false
  }
}
