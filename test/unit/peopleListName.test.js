import {describe, it, expect} from 'vitest'
import {GrampsjsViewPeople} from '../../src/views/GrampsjsViewPeople.js'

const view = {appState: {i18n: {lang: 'en'}}}
const row = profile =>
  GrampsjsViewPeople.prototype._formatRow.call(view, {
    gramps_id: 'I0000',
    profile,
  })

describe('People list name', () => {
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
