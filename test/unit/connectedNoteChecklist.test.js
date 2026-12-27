import {describe, it, expect} from 'vitest'
import '../../src/components/GrampsjsConnectedNote.js'

describe('saving checklists from a connected note', () => {
  it('saves the note with only the mark changed, one click after the other', async () => {
    // not attached to the page, so it loads nothing itself
    const el = document.createElement('grampsjs-connected-note')
    let note = {
      handle: 'n1',
      gramps_id: 'N0001',
      type: 'To Do',
      text: {_class: 'StyledText', string: '- [x] a\n- [ ] b', tags: []},
      profile: {},
      formatted: {html: ''},
    }
    const puts = []
    el._updateData = async () => {
      el._data = {data: note}
    }
    el._data = {data: note}
    el.appState = {
      apiPut: async (url, data) => {
        puts.push([url, data])
        note = {...note, text: data.text}
        return {data: []}
      },
    }
    el._handleChecklistToggle({detail: {index: 1, state: 'done'}})
    el._handleChecklistToggle({detail: {index: 0, state: 'open'}})
    await el._checklistSaves
    expect(puts.map(([url, data]) => [url, data.text.string])).toEqual([
      ['/api/notes/n1', '- [x] a\n- [x] b'],
      ['/api/notes/n1', '- [ ] a\n- [x] b'],
    ])
    expect(Object.keys(puts[0][1]).sort()).toEqual([
      'gramps_id',
      'handle',
      'text',
      'type',
    ])
  })
})
