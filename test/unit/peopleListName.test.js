import {describe, it, expect, beforeEach, afterEach} from 'vitest'
import {updateSettings} from '../../src/api.js'
import {GrampsjsViewPeople} from '../../src/views/GrampsjsViewPeople.js'

const view = {appState: {i18n: {lang: 'en'}}}
const row = profile =>
  GrampsjsViewPeople.prototype._formatRow.call(view, {
    gramps_id: 'I0000',
    profile,
  })

describe('People list name', () => {
  beforeEach(() => {
    updateSettings({nameFormat: '%m %f %y'}, true)
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('shows the formatted name from the profile', () => {
    expect(
      row({
        name_given: 'Кирилл',
        name_surname: 'Чеботарёв Валентинович',
        name_display: 'Кирилл Валентинович Чеботарёв',
      }).name
    ).toBe('Кирилл Валентинович Чеботарёв')
  })

  it('falls back to the parts without name_display', () => {
    expect(row({name_given: 'John', name_surname: 'Smith'}).name).toBe(
      'John Smith'
    )
  })
})

describe('People list columns', () => {
  const visibleKeys = (savedColumns, permissions = {}) => {
    const view = new GrampsjsViewPeople()
    view.appState = {settings: {columns: {people: savedColumns}}, permissions}
    return view._visibleColumns.map(col => col.key)
  }

  it('shows the default columns without a saved set', () => {
    expect(visibleKeys(undefined)).toEqual([
      'grampsId',
      'name',
      'birth',
      'death',
      'tags',
      'change',
    ])
  })

  it('keeps the name column of a column set saved before the rename', () => {
    expect(visibleKeys(['grampsId', 'surname', 'given', 'birth'])).toEqual([
      'grampsId',
      'name',
      'birth',
    ])
  })
})
