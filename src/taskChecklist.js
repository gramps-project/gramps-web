/*
Checklists in the description of a task: lines that start with "[ ]" or
"[x]" are items, shown as checkboxes. Toggling an item swaps one character
of the note's text, so the text keeps its length and the offsets of its
formatting stay valid.
*/

// a checklist line: optional spaces or tabs, then "[ ]", "[x]" or "[X]"
const CHECK_LINE = /^[ \t]*\[([ xX])\]/

// The items of the text as [{offset, checked, text}], where `offset` is the
// position of the "[" in the string
export function checklistItems(string) {
  const items = []
  let start = 0
  for (const line of (string ?? '').split('\n')) {
    const match = CHECK_LINE.exec(line)
    if (match) {
      items.push({
        offset: start + match[0].length - 3,
        checked: match[1] !== ' ',
        text: line.slice(match[0].length).trim(),
      })
    }
    start += line.length + 1
  }
  return items
}

// how many items of the text are checked, as {done, total}
export function checklistProgress(string) {
  const items = checklistItems(string)
  return {
    done: items.filter(item => item.checked).length,
    total: items.length,
  }
}

// The StyledText with item `index` checked or unchecked. Only the mark
// between the brackets changes; text without that item stays as it is.
export function toggleChecklistItem(text, index, checked) {
  const item = checklistItems(text?.string)[index]
  if (!item || item.checked === checked) {
    return text
  }
  const {string} = text
  const mark = checked ? 'x' : ' '
  return {
    ...text,
    string: `${string.slice(0, item.offset + 1)}${mark}${string.slice(
      item.offset + 2
    )}`,
  }
}

const BLOCKS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE'])
const LINE_ENDS = new Set(['UL', 'OL', 'P', 'DIV', 'BLOCKQUOTE'])

// whether the text node starts a line of the formatted note
function startsLine(node, container) {
  const prev = node.previousSibling
  if (prev) {
    // a line after a list, which the note view turns into a block, starts
    // a line as well
    return prev.nodeName === 'BR' || LINE_ENDS.has(prev.nodeName)
  }
  const parent = node.parentNode
  return parent === container || BLOCKS.has(parent?.nodeName)
}

// The nodes from `node` up to the end of its line
function lineNodes(node) {
  const nodes = []
  let current = node
  while (current && current.nodeName !== 'BR') {
    nodes.push(current)
    current = current.nextSibling
  }
  return nodes
}

/**
 * Replace the marks of the checklist lines in the formatted note in
 * `container` by checkboxes, in the order of the lines. Each line goes into a
 * `span.check-line`, which is `.checked` for a checked item. A checkbox
 * carries its item's number in `data-index` and is named by its line. Returns
 * the number of checkboxes.
 */
export function renderChecklistBoxes(container, {disabled = false} = {}) {
  const doc = container.ownerDocument
  const walker = doc.createTreeWalker(container, 4 /* SHOW_TEXT */)
  const starts = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (
      CHECK_LINE.test(node.data.replace(/^\s+/, '')) &&
      startsLine(node, container)
    ) {
      starts.push(node)
    }
  }
  starts.forEach((node, index) => {
    const lead = /^\s*/.exec(node.data)[0]
    const rest = node.data.slice(lead.length).replace(/^[ \t]*/, '')
    const checked = rest[1] !== ' '
    // the text after the mark, without the space that follows it
    node.data = rest.slice(3).replace(/^ /, '')
    const line = doc.createElement('span')
    line.className = checked ? 'check-line checked' : 'check-line'
    const nodes = lineNodes(node)
    node.parentNode.insertBefore(line, node)
    if (lead) {
      line.before(doc.createTextNode(lead))
    }
    line.append(...nodes)
    const box = doc.createElement('input')
    box.type = 'checkbox'
    box.className = 'check-box'
    box.checked = checked
    box.disabled = disabled
    box.dataset.index = `${index}`
    box.setAttribute('aria-label', line.textContent.trim())
    line.before(box)
  })
  return starts.length
}
