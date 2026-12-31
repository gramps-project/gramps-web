import {it, expect, vi} from 'vitest'
import {render} from 'lit'
import '../../src/components/GrampsjsNavigatorPanel.js'

function setup(canEdit) {
  const panel = document.createElement('grampsjs-navigator-panel')
  panel._ = s => s
  panel.appState = {permissions: {canEdit}, apiPut: vi.fn(), apiDelete: vi.fn()}
  const container = document.createElement('div')
  const draw = () => render(panel.renderContent(), container)
  return {panel, container, draw}
}

it('starts empty and keeps the read-only preview for viewers', () => {
  const {panel, container, draw} = setup(false)
  draw()
  expect(container.textContent).toContain('Select a person')
  expect(container.querySelector('small').textContent).toContain('Double-click')
  panel.grampsId = 'I1'
  panel._data = {gramps_id: 'I1', handle: 'R'}
  draw()
  expect(
    container.querySelector('md-icon-button[href]').getAttribute('href')
  ).toBe('/person/I1')
  expect(container.querySelector('#edit-person')).toBeNull()
  expect(container.querySelector('#add-relative')).toBeNull()
  expect(container.querySelector('#focus-person')).toBeTruthy()
  expect(container.querySelector('grampsjs-person[preview]')).toBeTruthy()
})

it('switches to the native person editor without a write and resets on selection changes', () => {
  const {panel, container, draw} = setup(true)
  panel.grampsId = 'I1'
  panel._data = {gramps_id: 'I1', handle: 'R'}
  draw()
  container.querySelector('#edit-person').click()
  draw()
  expect(container.querySelector('grampsjs-person[edit]')).toBeTruthy()
  expect(container.querySelector('grampsjs-person[preview]')).toBeNull()
  expect(panel.appState.apiPut).not.toHaveBeenCalled()
  panel.grampsId = 'I2'
  panel.willUpdate(new Map([['grampsId', 'I1']]))
  expect(panel.edit).toBe(false)
  expect(panel._data).toEqual({})
})

it('routes person edits through the existing handler only in edit mode', async () => {
  const {panel} = setup(true)
  panel.grampsId = 'I1'
  panel._data = {gramps_id: 'I1', handle: 'R', gender: 0}
  panel.appState.apiPut.mockResolvedValue({data: {}})
  const refresh = vi.spyOn(panel, '_updateData').mockResolvedValue()
  const event = {detail: {action: 'updateProp', data: {gender: 1}}}
  panel.handleEditAction(event)
  expect(panel.appState.apiPut).not.toHaveBeenCalled()
  panel.edit = true
  panel.handleEditAction(event)
  await Promise.resolve()
  expect(panel.appState.apiPut).toHaveBeenCalledWith(
    '/api/people/R',
    expect.objectContaining({gender: 1})
  )
  expect(refresh).toHaveBeenCalledWith(false)
  panel.appState.permissions.canEdit = false
  panel.handleEditAction(event)
  expect(panel.appState.apiPut).toHaveBeenCalledTimes(1)
})

it('keeps frontend-only labels in Ukrainian after Gramps translations load', async () => {
  const {grampsStrings} = await import('../../src/strings.js')
  const {default: uk} = await import('../../lang/uk.json')
  const {default: en} = await import('../../lang/en.json')
  const server = Object.fromEntries(grampsStrings.map(key => [key, key]))
  const merged = {...uk, ...server}
  for (const key of [
    'Tree Navigator',
    'Expand partner’s tree',
    'Double-click a person to focus the tree on them.',
    'Select a person in the tree to view their details.',
    'Focus on person',
    'Finish editing',
  ]) {
    expect(en[key]).toBe(key)
    expect(merged[key]).toMatch(/[а-яіїє]/i)
    expect(merged[key]).toBe(uk[key])
  }
})

it('uses the person currently displayed for both tree actions', () => {
  const {panel, container, draw} = setup(true)
  const events = []
  for (const type of ['add-new-person-relation', 'pedigree:person-selected']) {
    panel.addEventListener(type, event => events.push([type, event.detail]))
  }
  for (const id of ['I1', 'I2']) {
    panel.grampsId = id
    panel._data = {gramps_id: id, handle: 'handle-' + id}
    draw()
    expect(
      [...container.querySelectorAll('.tree-actions md-icon-button')].map(
        button => button.id
      )
    ).toEqual(['focus-person', 'add-relative'])
    container.querySelector('#add-relative').click()
    container.querySelector('#focus-person').click()
  }
  expect(events).toEqual([
    ['add-new-person-relation', {handle: 'handle-I1'}],
    ['pedigree:person-selected', {grampsId: 'I1'}],
    ['add-new-person-relation', {handle: 'handle-I2'}],
    ['pedigree:person-selected', {grampsId: 'I2'}],
  ])
  expect(panel.appState.apiPut).not.toHaveBeenCalled()
})

it('shows the family preview and its own page link without person controls', () => {
  const panel = document.createElement('grampsjs-navigator-family')
  panel._ = s => s
  panel.appState = {permissions: {canEdit: true}}
  panel.grampsId = 'F2'
  panel._data = {handle: 'f2', gramps_id: 'F2'}
  const container = document.createElement('div')
  render(panel.renderContent(), container)
  expect(container.querySelector('grampsjs-family[preview]')).toBeTruthy()
  expect(container.querySelector('[href="/family/F2"]')).toBeTruthy()
  expect(container.querySelector('#add-relative,#focus-person')).toBeNull()
})

it('resizes the panel by the drag distance while leaving room for the tree', async () => {
  await import('../../src/components/GrampsjsNavigatorChart.js')
  const chart = document.createElement('grampsjs-navigator-chart')
  const style = document.createElement('div').style
  const divider = {
    parentElement: {clientWidth: 1000, style},
    nextElementSibling: {getBoundingClientRect: () => ({width: 350})},
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
  }
  const event = {
    currentTarget: divider,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientX: 650,
  }
  chart._startResize(event)
  expect(divider.setPointerCapture).toHaveBeenCalledWith(1)
  for (const [clientX, width] of [
    [550, 450],
    [0, 650],
    [990, 280],
  ]) {
    chart._resizePanel({...event, clientX})
    expect(style.getPropertyValue('--panel-width')).toBe(width + 'px')
  }
  chart._resizeKey({
    currentTarget: divider,
    key: 'ArrowRight',
    preventDefault: vi.fn(),
  })
  expect(style.getPropertyValue('--panel-width')).toBe('330px')
})

it('omits only the focus action for the current tree root', () => {
  const {panel, container, draw} = setup(true)
  panel.grampsId = 'I1'
  panel._data = {gramps_id: 'I1', handle: 'R'}
  panel.focusId = 'I1'
  draw()
  expect(container.querySelector('#focus-person')).toBeNull()
  expect(container.querySelector('#add-relative')).toBeTruthy()
  panel.focusId = 'I2'
  draw()
  expect(container.querySelector('#focus-person')).toBeTruthy()
})

it('keeps global edit and delete commands out of the embedded view', async () => {
  const {panel} = setup(true)
  panel._boundDeleteSelf = vi.fn()
  panel._boundToggleEditMode = vi.fn()
  document.body.append(panel)
  try {
    await panel.updateComplete
    window.dispatchEvent(new CustomEvent('edit-mode:toggle'))
    window.dispatchEvent(new CustomEvent('edit-mode:delete'))
    expect(panel._boundToggleEditMode).not.toHaveBeenCalled()
    expect(panel._boundDeleteSelf).not.toHaveBeenCalled()
  } finally {
    panel.remove()
  }
})

it('loads a preview without opening a page in the object history', async () => {
  const {panel} = setup(false)
  panel.appState.i18n = {lang: 'en'}
  panel.grampsId = 'I1'
  const person = {gramps_id: 'I1', handle: 'R'}
  panel.appState.apiGet = vi.fn().mockResolvedValue({data: [person]})
  const loaded = vi.fn()
  panel.addEventListener('object:loaded', loaded)
  await panel._updateData()
  expect(panel._data).toEqual(person)
  expect(loaded).not.toHaveBeenCalled()
})

it('keeps the navigator viewport and selection separate from the relationship chart', async () => {
  const {GrampsjsViewTree} = await import('../../src/views/GrampsjsViewTree.js')
  const view = new GrampsjsViewTree()
  view.grampsId = 'I1'
  view.appState = {
    settings: {},
    permissions: {canEdit: true},
    i18n: {lang: 'en', strings: {}},
  }
  view.renderRoot = document.createElement('div')
  const container = document.createElement('div')
  container.id = 'chart'
  view.renderRoot.append(container)
  view._chart = 'navigator'
  render(view.renderChart(), container)
  const navigator = view._chartComponent()
  expect(navigator.localName).toBe('grampsjs-navigator-chart')
  expect(view._chartViewport()).toBe(navigator.viewport)
  expect(navigator.grampsId).toBe('I1')
  expect(navigator.chartOptions().selectedHandle).toBeUndefined()
  navigator.chartOptions().choose({gramps_id: 'I2', handle: 'P'})
  expect(navigator.chartOptions().selectedHandle).toBe('P')
  expect(navigator.grampsId).toBe('I1')
  view._chart = 'relationship'
  render(view.renderChart(), container)
  const relationship = view._chartComponent()
  expect(relationship.localName).toBe('grampsjs-relationship-chart')
  expect(relationship.chartOptions().choose).toBeUndefined()
  expect(relationship.chartOptions().canEdit).toBeFalsy()
})

it('persists an unchecked partner option and restores the default on reset', async () => {
  const {chartDefinitions} = await import(
    '../../src/views/treeChartDefinitions.js'
  )
  const {chartSettingValues} = await import('../../src/views/chartSettings.js')
  const definition = chartDefinitions.navigator
  const dialog = document.createElement('grampsjs-chart-settings')
  dialog.appState = {i18n: {strings: {}, lang: 'en'}}
  dialog.settings = definition.settings
  dialog.values = chartSettingValues(definition)
  const saved = {}
  dialog.addEventListener('chart-settings:changed', event => {
    Object.assign(saved, event.detail.changes)
    dialog.values = chartSettingValues(definition, saved)
  })
  document.body.append(dialog)
  try {
    await dialog.updateComplete
    const checkbox = dialog.renderRoot.querySelector('#setting-expandPartner')
    expect(checkbox.checked).toBe(true)
    checkbox.checked = false
    checkbox.dispatchEvent(new Event('change'))
    await dialog.updateComplete
    expect(saved.navigatorChartExpandPartner).toBe(false)
    expect(dialog.values.expandPartner).toBe(false)
    dialog._resetSettings()
    await dialog.updateComplete
    expect(checkbox.checked).toBe(true)
  } finally {
    dialog.remove()
  }
})
