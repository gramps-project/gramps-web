import {afterEach, describe, expect, it} from 'vitest'

import '../../src/components/GrampsjsMapSearchbox.js'
import '../../src/components/GrampsjsPlaceBox.js'

const appState = {i18n: {lang: 'en', strings: {}}, settings: {}}
const events = [
  {handle: 'other', gramps_id: 'E0001', type: 'Birth'},
  {handle: 'ancestor', gramps_id: 'E0002', type: 'Marriage'},
]
const profiles = [{summary: 'Other birth'}, {summary: 'Ancestor marriage'}]
const place = {
  gramps_id: 'P0001',
  name: {value: 'Test place'},
  lat: 51,
  long: 5,
  extended: {backlinks: {event: events}},
  profile: {references: {event: profiles}},
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('map place details', () => {
  it('updates the visible events while keeping each event with its profile', async () => {
    const box = document.createElement('grampsjs-place-box')
    Object.assign(box, {appState, loading: false, _data: {data: place}})
    document.body.append(box)
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events').data).toEqual(events)

    box.eventHandles = new Set(['ancestor'])
    await box.updateComplete
    const list = box.renderRoot.querySelector('grampsjs-events')
    expect(list.data).toEqual([events[1]])
    expect(list.profile).toEqual([profiles[1]])

    box.eventHandles = new Set()
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events')).toBeNull()
    expect(box.renderRoot.querySelector('md-text-button').href).toBe(
      '/place/P0001'
    )

    box.eventHandles = null
    await box.updateComplete
    expect(box.renderRoot.querySelector('grampsjs-events').profile).toEqual(
      profiles
    )
  })

  it('keeps person controls available when the details panel is closed', async () => {
    const box = document.createElement('grampsjs-map-searchbox')
    box.appState = appState
    const controls = document.createElement('div')
    controls.slot = 'person-scope'
    box.append(controls)
    document.body.append(box)
    await box.updateComplete

    box.showDetails()
    await box.updateComplete
    box._toggleFilters()
    await box.updateComplete
    box._toggleFilters()
    await box.updateComplete

    const slot = box.renderRoot.querySelector('slot[name="person-scope"]')
    const panel = box.renderRoot.querySelector('#panel')
    expect(panel.classList.contains('hidden')).toBe(true)
    expect(panel.contains(slot)).toBe(false)
    expect(slot.assignedElements()).toEqual([controls])
    // happy-dom does not signal a slot change when the host's children change.
    slot.dispatchEvent(new Event('slotchange'))
    expect(box.hasAttribute('has-person-scope')).toBe(true)

    controls.remove()
    slot.dispatchEvent(new Event('slotchange'))
    expect(box.hasAttribute('has-person-scope')).toBe(false)
  })
})
