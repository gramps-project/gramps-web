import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  GrampsjsFilters,
  keyFromNestedDialog,
  popoverLeft,
} from '../../src/components/GrampsjsFilters.js'
import {chipLabel, textFilter} from '../../src/filterDefinitions.js'
import {newCondition, newGroup} from '../../src/filterBuilder.js'

const name = textFilter(s => s, {label: 'Name', rule: 'HasName'})
const status = {
  id: 'status',
  label: 'Status',
  editor: 'checkboxes',
  entries: [
    {label: 'Open', rule: {name: 'IsOpen'}},
    {label: 'Done', rule: {name: 'IsDone'}},
  ],
}

async function mount(props = {}) {
  const el = new GrampsjsFilters()
  el.appState = {i18n: {lang: 'en', strings: {}}}
  el.definitions = [name, status]
  Object.assign(el, {open: true, ...props})
  document.body.appendChild(el)
  await el.updateComplete
  return el
}

const $ = (el, selector) => el.shadowRoot.querySelector(selector)
const chip = (el, id) => $(el, `button.open[data-section="${id}"]`)

async function openStatus(el) {
  chip(el, 'status').click()
  await vi.waitFor(() => expect($(el, '.popover')).not.toBeNull())
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('filter chips', () => {
  it('shows the chips only while the filters are open', async () => {
    const el = await mount({open: false})
    expect(chip(el, 'status')).toBeNull()
    el.open = true
    await el.updateComplete
    expect(chip(el, 'status')).not.toBeNull()
    expect(chip(el, 'HasName:0')).not.toBeNull()
  })

  it('offers the advanced filter for lists with a namespace', async () => {
    const el = await mount()
    expect($(el, '#advanced')).toBeNull()
    el.namespace = 'people'
    await el.updateComplete
    expect($(el, '#advanced')).not.toBeNull()
  })

  it('opens one popover at a time and closes it on a second click', async () => {
    const el = await mount()
    await openStatus(el)
    expect(chip(el, 'status').getAttribute('aria-expanded')).toBe('true')
    chip(el, 'status').click()
    await el.updateComplete
    expect($(el, '.popover')).toBeNull()
  })

  it('closes the popover on Escape and on a click outside', async () => {
    const el = await mount()
    await openStatus(el)
    $(el, '.popover').dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})
    )
    await el.updateComplete
    expect($(el, '.popover')).toBeNull()
    await openStatus(el)
    document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}))
    await el.updateComplete
    expect($(el, '.popover')).toBeNull()
  })

  it('applies the rules of the open section and clears them', async () => {
    const el = await mount()
    await openStatus(el)
    $(el, 'grampsjs-filter-checkboxes').dispatchEvent(
      new CustomEvent('filter-section:change', {
        bubbles: true,
        composed: true,
        detail: {rules: [{name: 'IsOpen'}]},
      })
    )
    await el.updateComplete
    expect(el.filters).toEqual([{name: 'IsOpen'}])
    expect(chip(el, 'status').textContent).toContain('Status: Open')
    $(el, 'button.clear').click()
    await el.updateComplete
    expect(el.filters).toEqual([])
  })

  it('hides the section chips while the advanced filter is active', async () => {
    const el = await mount({namespace: 'people'})
    const tree = newGroup('or')
    tree.children = [newCondition('A', ['1']), newCondition('B', ['2'])]
    el._tree = tree
    await el.updateComplete
    expect(chip(el, 'status')).toBeNull()
    expect($(el, '.advanced')).not.toBeNull()
  })
})

describe('chip helpers', () => {
  it('lists the active values after the label', () => {
    expect(chipLabel(s => s, status, [])).toBe('Status')
    expect(
      chipLabel(s => s, status, [{name: 'IsOpen'}, {name: 'IsDone'}])
    ).toBe('Status: Open, Done')
  })

  it('keeps the popover inside its container', () => {
    expect(popoverLeft(100, 300, 1000)).toBe(100)
    expect(popoverLeft(900, 300, 1000)).toBe(700)
    expect(popoverLeft(50, 400, 350)).toBe(0)
  })

  it('tells keys of a nested dialog apart', () => {
    const popover = document.createElement('div')
    const dialog = document.createElement('md-dialog')
    expect(keyFromNestedDialog([dialog, popover], popover)).toBe(true)
    expect(keyFromNestedDialog([popover, dialog], popover)).toBe(false)
  })
})
