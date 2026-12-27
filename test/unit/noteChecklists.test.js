import {describe, it, expect} from 'vitest'
import {
  checklistItems,
  nextState,
  renderChecklists,
  setChecklistItem,
} from '../../src/components/noteChecklists.js'
import {renderLists} from '../../src/components/noteLists.js'

const TEXT = [
  'Plan',
  '- [ ] order the birth record',
  '- [x] ask the parish',
  '  - [/] read the church book',
  '3. [-] visit the archive',
  '[X] bare done',
  'a line with [ ] inside',
  '[ ]no space is no item',
]

const STRING = TEXT.join('\n')

describe('checklistItems', () => {
  it('finds items after list markers and bare ones, with their state', () => {
    expect(checklistItems(STRING).map(({state}) => state)).toEqual([
      'open',
      'done',
      'in-progress',
      'cancelled',
      'done',
    ])
  })

  it('points the offset at the opening bracket', () => {
    for (const {offset} of checklistItems(STRING)) {
      expect(STRING[offset]).toBe('[')
    }
  })

  it('handles empty text', () => {
    expect(checklistItems(undefined)).toEqual([])
  })
})

describe('nextState', () => {
  it('ticks open and in-progress items and unticks done ones', () => {
    expect(nextState('open')).toBe('done')
    expect(nextState('in-progress')).toBe('done')
    expect(nextState('done')).toBe('open')
  })
})

describe('setChecklistItem', () => {
  const text = {_class: 'StyledText', string: STRING, tags: [{name: 'BOLD'}]}

  it('swaps only the mark of the item', () => {
    const result = setChecklistItem(text, 2, 'done')
    expect(result.string).toBe(STRING.replace('  - [/] read', '  - [x] read'))
    expect(result.string.length).toBe(STRING.length)
    expect(result.tags).toBe(text.tags)
  })

  it('writes every state', () => {
    expect(setChecklistItem(text, 0, 'in-progress').string).toContain(
      '- [/] order'
    )
    expect(setChecklistItem(text, 1, 'open').string).toContain('- [ ] ask')
    expect(setChecklistItem(text, 0, 'cancelled').string).toContain(
      '- [-] order'
    )
  })

  it('keeps the text if nothing changes', () => {
    expect(setChecklistItem(text, 1, 'done')).toBe(text)
    expect(setChecklistItem(text, 9, 'done')).toBe(text)
    expect(setChecklistItem(text, 0, 'nonsense')).toBe(text)
  })
})

describe('renderChecklists', () => {
  // the note HTML as the backend makes it, lines separated by <br />
  const html = lines => `<div>\n<p>\n${lines.join('<br />\n')}\n</p>\n</div>`

  function render(lines, options) {
    const container = document.createElement('div')
    container.innerHTML = html(lines)
    renderLists(container)
    const count = renderChecklists(container, options)
    return {container, count}
  }

  const boxes = container => [...container.querySelectorAll('.check-box')]

  it('replaces the marks by checkboxes in list items and bare lines', () => {
    const {container, count} = render(TEXT)
    expect(count).toBe(5)
    expect(
      boxes(container).map(box => [
        box.nextElementSibling.className,
        box.checked,
        box.indeterminate,
        box.disabled,
        box.getAttribute('aria-label'),
      ])
    ).toEqual([
      ['check-line open', false, false, true, 'order the birth record'],
      ['check-line done', true, false, true, 'ask the parish'],
      ['check-line in-progress', false, true, true, 'read the church book'],
      ['check-line cancelled', false, false, true, 'visit the archive'],
      ['check-line done', true, false, true, 'bare done'],
    ])
    expect(container.textContent).not.toContain('[x]')
    expect(container.textContent).toContain('a line with [ ] inside')
  })

  it('marks list items with a checkbox so their bullet can be hidden', () => {
    const {container} = render(['- [ ] a', '- b'])
    expect(
      [...container.querySelectorAll('li')].map(li =>
        li.classList.contains('check-item')
      )
    ).toEqual([true, false])
  })

  it('puts each line with its state in a span', () => {
    const {container} = render(['[x] a <b>bold</b> word', 'next'])
    const line = container.querySelector('.check-line')
    expect(line.className).toBe('check-line done')
    expect(line.textContent).toBe('a bold word')
    expect(line.parentNode.textContent).toContain('next')
    expect(line.contains(container.querySelector('br'))).toBe(false)
  })

  it('lets editors change all but cancelled items', () => {
    const {container} = render(TEXT, {editable: true})
    expect(
      boxes(container).map(box => [
        box.dataset.index,
        box.dataset.state,
        box.disabled,
      ])
    ).toEqual([
      ['0', 'open', false],
      ['1', 'done', false],
      ['2', 'in-progress', false],
      ['3', 'cancelled', true],
      ['4', 'done', false],
    ])
  })
})
