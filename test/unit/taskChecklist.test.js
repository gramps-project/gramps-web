import {describe, it, expect} from 'vitest'

import {
  checklistItems,
  checklistProgress,
  renderChecklistBoxes,
  toggleChecklistItem,
} from '../../src/taskChecklist.js'

const STRING =
  'Ask the family:\n[ ] Wedding year\n[x] Death year\n  [X] Place\nNot [ ] an item'

describe('checklistItems', () => {
  it('finds the lines that start with a mark', () => {
    expect(checklistItems(STRING)).toEqual([
      {offset: 16, checked: false, text: 'Wedding year'},
      {offset: 33, checked: true, text: 'Death year'},
      {offset: 50, checked: true, text: 'Place'},
    ])
    expect(STRING.slice(16, 19)).toBe('[ ]')
    expect(STRING.slice(50, 53)).toBe('[X]')
  })

  it('has no items for text without marks', () => {
    expect(checklistItems('')).toEqual([])
    expect(checklistItems(undefined)).toEqual([])
    expect(checklistItems('[] no\n[y] no\n- [ ] no')).toEqual([])
  })

  it('counts the checked items', () => {
    expect(checklistProgress(STRING)).toEqual({done: 2, total: 3})
    expect(checklistProgress('plain')).toEqual({done: 0, total: 0})
  })
})

describe('toggleChecklistItem', () => {
  const text = {
    _class: 'StyledText',
    string: STRING,
    tags: [{name: 'bold', ranges: [[20, 27]], value: null}],
  }

  it('checks an item by swapping one character', () => {
    const toggled = toggleChecklistItem(text, 0, true)
    expect(toggled.string).toBe(STRING.replace('[ ] Wedding', '[x] Wedding'))
    expect(toggled.string.length).toBe(STRING.length)
    expect(toggled.tags).toBe(text.tags)
    expect(toggled._class).toBe('StyledText')
  })

  it('unchecks an item', () => {
    const toggled = toggleChecklistItem(text, 2, false)
    expect(toggled.string).toBe(STRING.replace('[X] Place', '[ ] Place'))
  })

  it('leaves the text alone if nothing changes', () => {
    expect(toggleChecklistItem(text, 1, true)).toBe(text)
    expect(toggleChecklistItem(text, 7, true)).toBe(text)
  })

  it('keeps characters outside the basic plane in place', () => {
    const t = {string: '😀 ok\n[ ] 😀 item', tags: []}
    expect(toggleChecklistItem(t, 0, true).string).toBe('😀 ok\n[x] 😀 item')
  })
})

describe('renderChecklistBoxes', () => {
  function container(html) {
    const div = document.createElement('div')
    div.innerHTML = html
    return div
  }

  it('turns the marks of lines into checkboxes in order', () => {
    const div = container(
      '<p>\nList:<br>\n[ ] 1. <a href="/event/E1">Wedding</a>: which year?<br>\n[x] 2. Death.\n</p><p>Not [ ] this</p>'
    )
    expect(renderChecklistBoxes(div)).toBe(2)
    const boxes = [...div.querySelectorAll('input.check-box')]
    expect(boxes.map(b => [b.dataset.index, b.checked])).toEqual([
      ['0', false],
      ['1', true],
    ])
    expect(boxes[0].getAttribute('aria-label')).toBe('1. Wedding: which year?')
    const lines = [...div.querySelectorAll('.check-line')]
    expect(lines[0].querySelector('a').getAttribute('href')).toBe('/event/E1')
    expect(lines[1].classList.contains('checked')).toBe(true)
    expect(div.textContent).not.toContain('[x]')
    expect(div.textContent).toContain('Not [ ] this')
  })

  it('finds lines that follow a list', () => {
    const div = container(
      '<p>Where:<ul><li>Couple</li></ul>[ ] one<br>\n[x] two</p>'
    )
    expect(renderChecklistBoxes(div)).toBe(2)
  })

  it('disables the checkboxes for viewers', () => {
    const div = container('<p>[ ] one</p>')
    renderChecklistBoxes(div, {disabled: true})
    expect(div.querySelector('input').disabled).toBe(true)
  })

  it('ignores marks in the middle of a line', () => {
    const div = container('<p>see <b>[ ] here</b></p>')
    expect(renderChecklistBoxes(div)).toBe(0)
  })
})
