/*
Checklists in notes, written like Markdown task lists: a line that starts
with "[ ]", "[x]", "[/]" or "[-]", optionally after a list marker such as
"- " or "1. ", shows a checkbox for an item that is open, done, in progress
or cancelled. Where the note can be edited, clicking a checkbox changes the
mark in the note's text, which keeps its length, so the offsets of its
formatting stay valid.
*/

const STATES = {
  ' ': 'open',
  x: 'done',
  X: 'done',
  '/': 'in-progress',
  '-': 'cancelled',
}

const MARKS = {open: ' ', done: 'x', 'in-progress': '/', cancelled: '-'}

// spaces or tabs, an optional list marker, then the mark and a space or the
// end of the line
const ITEM_LINE =
  /^([ \t]*(?:[-*+][ \t]+|\d+[.)][ \t]+)?)\[([ xX/-])\](?=[ \t]|$)/

// The items of the text as [{offset, state}], in the order of the lines,
// where `offset` is the position of the "[" in the string
export function checklistItems(string) {
  const items = []
  let start = 0
  for (const line of (string ?? '').split('\n')) {
    const match = ITEM_LINE.exec(line)
    if (match) {
      items.push({offset: start + match[1].length, state: STATES[match[2]]})
    }
    start += line.length + 1
  }
  return items
}

// The state an item gets when its checkbox is clicked: done if it is open or
// in progress, open if it is done. Cancelled items can't be clicked.
export function nextState(state) {
  return state === 'done' ? 'open' : 'done'
}

// The StyledText with item `index` in the state. Only the mark between the
// brackets changes; text without that item stays as it is.
export function setChecklistItem(text, index, state) {
  const item = checklistItems(text?.string)[index]
  if (!item || item.state === state || !(state in MARKS)) {
    return text
  }
  const {string} = text
  return {
    ...text,
    string: `${string.slice(0, item.offset + 1)}${MARKS[state]}${string.slice(
      item.offset + 2
    )}`,
  }
}

// a mark at the start of the text of a rendered line, after its list marker
const MARK = /^[ \t]*\[([ xX/-])\](?=[ \t]|$)/

const BLOCKS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE'])
const LINE_ENDS = new Set(['UL', 'OL', 'P', 'DIV', 'BLOCKQUOTE'])

// whether the text node starts a line of the rendered note, which is the
// case after a line break, a list, or the marker of a list item
function startsLine(node, container) {
  const prev = node.previousSibling
  if (prev) {
    return (
      prev.nodeName === 'BR' ||
      LINE_ENDS.has(prev.nodeName) ||
      prev.classList?.contains('list-marker') ||
      prev.classList?.contains('list-gap')
    )
  }
  const parent = node.parentNode
  return parent === container || BLOCKS.has(parent?.nodeName)
}

// The nodes from `node` up to the end of its line, which is a line break or
// a block such as a nested list
function lineNodes(node) {
  const nodes = []
  let current = node
  while (
    current &&
    current.nodeName !== 'BR' &&
    !LINE_ENDS.has(current.nodeName)
  ) {
    nodes.push(current)
    current = current.nextSibling
  }
  return nodes
}

/**
 * Replace the marks of the items in the rendered note in `container` by
 * checkboxes, in the order of the lines. Each line goes into a
 * `span.check-line` with its state as a class; a list item that holds one
 * gets the class `check-item`, so that its bullet can be hidden like on
 * GitHub. A checkbox carries its item's number in `data-index` and its state
 * in `data-state`, and is named by its line. Unless `editable`, the boxes
 * can't be changed; cancelled items never can. Returns the number of
 * checkboxes.
 */
export function renderChecklists(container, {editable = false} = {}) {
  const doc = container.ownerDocument
  const walker = doc.createTreeWalker(container, 4 /* SHOW_TEXT */)
  const starts = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (
      MARK.test(node.data.replace(/^[\r\n]+/, '')) &&
      startsLine(node, container)
    ) {
      starts.push(node)
    }
  }
  starts.forEach((node, index) => {
    const lead = /^[\r\n]*/.exec(node.data)[0]
    const rest = node.data.slice(lead.length).replace(/^[ \t]*/, '')
    const state = STATES[rest[1]]
    // the text after the mark, without the space that follows it
    node.data = rest.slice(3).replace(/^[ \t]/, '')
    const line = doc.createElement('span')
    line.className = `check-line ${state}`
    const nodes = lineNodes(node)
    node.parentNode.insertBefore(line, node)
    if (lead) {
      line.before(doc.createTextNode(lead))
    }
    line.append(...nodes)
    const box = doc.createElement('input')
    box.type = 'checkbox'
    box.className = 'check-box'
    box.checked = state === 'done'
    box.indeterminate = state === 'in-progress'
    box.disabled = !editable || state === 'cancelled'
    box.dataset.index = `${index}`
    box.dataset.state = state
    box.setAttribute('aria-label', line.textContent.trim())
    line.before(box)
    line.parentNode.closest?.('li')?.classList.add('check-item')
  })
  return starts.length
}
