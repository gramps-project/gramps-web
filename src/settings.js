// User settings, which live in the browser's localStorage.
//
// This module is kept free of imports from the rest of the app (util.js
// imports personName.js, which reads the settings): importing api.js here
// would create a cycle api.js -> util.js -> personName.js -> api.js.

import {jwtDecode} from 'jwt-decode'

export function getTreeId() {
  const accessToken = localStorage.getItem('access_token')
  let claims = {}
  try {
    claims = jwtDecode(accessToken) || {}
  } catch {
    claims = {}
  }
  return claims.tree
}

// grampsjs_settings are tree-independent settings
// grampsjs_settings_tree are tree-dependendent settings
// this function returns all of them without distinguishing
export function getSettings() {
  try {
    const settingString = localStorage.getItem('grampsjs_settings')
    const settings = JSON.parse(settingString) || {}
    const settingStringTree = localStorage.getItem('grampsjs_settings_tree')
    const treeId = getTreeId() || 'unknown'
    const settingsTree = JSON.parse(settingStringTree)?.[treeId] || {}
    return {...settings, ...settingsTree}
  } catch (e) {
    return {}
  }
}

// update the settings; if `tree` is true, update the tree-dependent settings
// otherwise the tree-independent ones
export function updateSettings(settings, tree = false) {
  const key = tree ? 'grampsjs_settings_tree' : 'grampsjs_settings'
  const settingString = localStorage.getItem(key)
  const parsedSettings = JSON.parse(settingString) || {}
  const treeId = getTreeId() || 'unknown'
  const existingSettings = tree ? parsedSettings?.[treeId] : parsedSettings
  const finalSettings = {...existingSettings, ...settings}
  const data = tree
    ? {...parsedSettings, [treeId]: finalSettings}
    : finalSettings
  localStorage.setItem(key, JSON.stringify(data))
  window.dispatchEvent(
    new CustomEvent('settings:changed', {bubbles: true, composed: true})
  )
}
