import {describe, it, expect, afterEach, vi} from 'vitest'

// tippy.js cannot find the tooltip targets in happy-dom
vi.mock('tippy.js', () => ({default: () => ({setContent() {}})}))

// The page's child components are not under test here
function stub(name) {
  return () => {
    customElements.define(name, class extends HTMLElement {})
    return {}
  }
}
vi.mock('../../src/components/GrampsjsEditor.js', stub('grampsjs-editor'))
vi.mock('../../src/components/GrampsjsGallery.js', stub('grampsjs-gallery'))
vi.mock('../../src/components/GrampsjsTags.js', stub('grampsjs-tags'))
vi.mock(
  '../../src/components/GrampsjsConnectedNote.js',
  stub('grampsjs-connected-note')
)
vi.mock(
  '../../src/components/GrampsjsFormNewTag.js',
  stub('grampsjs-form-new-tag')
)

// The Material selects and dialogs animate, which happy-dom does not
// implement.
if (!HTMLElement.prototype.animate) {
  HTMLElement.prototype.animate = function animate() {
    return {
      addEventListener() {},
      cancel() {},
      finished: Promise.resolve(),
    }
  }
}

const {GrampsjsViewTask} = await import('../../src/views/GrampsjsViewTask.js')

const mounted = []

const TODO = {handle: 'todo', name: 'ToDo'}

function source({
  status = 'Open',
  priority = '5',
  notes = [],
  media = [],
} = {}) {
  return {
    handle: 's1',
    gramps_id: 'S0001',
    title: 'Find the census',
    attribute_list: [
      {type: 'Status', value: status},
      {type: 'Priority', value: priority},
    ],
    note_list: notes.map(note => note.handle),
    media_list: media,
    tag_list: ['todo'],
    extended: {notes, media: [], tags: [TODO]},
  }
}

async function mount(data, {canEdit = true} = {}) {
  const el = document.createElement('grampsjs-task')
  el.appState = {
    i18n: {lang: 'en', strings: {}},
    permissions: {canEdit, canAdd: canEdit},
  }
  el.source = data
  el.events = []
  for (const name of ['edit:action', 'task:delete']) {
    el.addEventListener(name, e => el.events.push({name, detail: e.detail}))
  }
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}

afterEach(() => {
  mounted.splice(0).forEach(el => el.remove())
})

const $ = (el, selector) => el.shadowRoot.querySelector(selector)
const headings = el =>
  [...el.shadowRoot.querySelectorAll('h3')].map(h => h.textContent.trim())
const rowText = (el, label) =>
  [...el.shadowRoot.querySelectorAll('.prop-row')]
    .map(row => row.textContent.replace(/\s+/g, ' ').trim())
    .find(text => text.startsWith(label))

describe('task page for viewers', () => {
  it('shows the properties as plain values', async () => {
    const data = source({status: 'Blocked', priority: '1'})
    const el = await mount(data, {canEdit: false})
    expect($(el, 'button.prop-row')).toBeNull()
    expect($(el, 'md-menu#menu-status')).toBeNull()
    expect(rowText(el, 'Status')).toBe('Status Blocked')
    expect(rowText(el, 'Priority')).toBe('Priority High')
    expect(rowText(el, 'ID')).toBe('ID S0001')
  })

  it('hides empty sections and the editing controls', async () => {
    const el = await mount(source(), {canEdit: false})
    expect(headings(el)).toEqual([])
    expect($(el, '#btn-done')).toBeNull()
    expect($(el, '#btn-add-tag')).toBeNull()
    expect($(el, 'grampsjs-editable-title').editable).toBe(false)
  })

  it('shows the description with its checklist progress', async () => {
    const note = {
      handle: 'n1',
      gramps_id: 'N1',
      text: {string: 'Look\n[x] 1900\n[ ] 1910'},
    }
    const el = await mount(source({notes: [note]}), {canEdit: false})
    el.noteHtml = '<p>Look<br>[x] 1900<br>[ ] 1910</p>'
    await el.updateComplete
    expect(headings(el)).toEqual(['Description'])
    expect($(el, '.progress').textContent).toContain('1 of 2')
    const content = $(el, 'grampsjs-note-content')
    expect(content.checklistDisabled).toBe(true)
  })
})

describe('task page for editors', () => {
  it('shows the empty sections with the controls that fill them', async () => {
    const el = await mount(source())
    expect(headings(el)).toEqual(['Description', 'Attachments'])
    expect($(el, '#btn-add-note')).not.toBeNull()
    expect($(el, '#btn-edit-gallery')).not.toBeNull()
    expect($(el, '#btn-add-tag')).not.toBeNull()
  })

  it('starts a missing description from empty text', async () => {
    const el = await mount(source())
    $(el, '#btn-add-note').click()
    await el.updateComplete
    expect($(el, '#task-note-editor').initialData).toEqual({
      _class: 'StyledText',
      string: '',
      tags: [],
    })
  })

  it('offers an unknown status in the status menu', async () => {
    const el = await mount(source({status: 'Waiting'}))
    const values = [
      ...el.shadowRoot.querySelectorAll('#menu-status md-menu-item'),
    ].map(item => item.dataset.value)
    expect(values).toEqual([
      'Open',
      'In Progress',
      'Blocked',
      'Done',
      'Waiting',
    ])
  })

  it('updates the attribute that changed', async () => {
    const el = await mount(source())
    el._setAttribute('Status', 'Done')
    el._setAttribute('Priority', '5')
    expect(el.events).toEqual([
      {
        name: 'edit:action',
        detail: {
          action: 'updateAttribute',
          data: {type: 'Status', value: 'Done'},
          index: 0,
        },
      },
    ])
  })

  it('adds a missing attribute', async () => {
    const data = source()
    data.attribute_list = []
    const el = await mount(data)
    el._setAttribute('Priority', '1')
    expect(el.events[0].detail).toEqual({
      action: 'addAttribute',
      data: {type: 'Priority', value: '1'},
    })
  })

  it('marks the task done and reopens it', async () => {
    const el = await mount(source())
    $(el, '#btn-done').click()
    expect(el.events[0].detail.data).toEqual({type: 'Status', value: 'Done'})
    const done = await mount(source({status: 'Done'}))
    expect($(done, '#btn-done').textContent).toContain('Reopen')
  })

  it('opens the task as a source and toggles its privacy', async () => {
    const el = await mount(source())
    const navs = []
    el.addEventListener('nav', e => navs.push(e.detail.path))
    await el._handleMoreAction('source')
    await el._handleMoreAction('private')
    expect(navs).toEqual(['source/S0001'])
    expect(el.events[0].detail).toEqual({
      action: 'updateProp',
      data: {private: true},
    })
  })

  it('deletes only after confirming', async () => {
    const el = await mount(source())
    await el._handleMoreAction('delete')
    await el.updateComplete
    const buttons = [
      ...el.shadowRoot.querySelectorAll('md-dialog md-text-button'),
    ]
    expect(el.events).toEqual([])
    buttons.find(b => b.textContent.includes('Delete')).click()
    await el.updateComplete
    expect(el.events.map(e => e.name)).toEqual(['task:delete'])
    expect($(el, 'md-dialog')).toBeNull()
  })

  it('saves a toggled checklist item with only its mark changed', async () => {
    const note = {
      handle: 'n1',
      gramps_id: 'N1',
      text: {
        string: 'Do\n[ ] one\n[ ] two',
        tags: [{name: 'bold', ranges: [[0, 2]]}],
      },
    }
    const el = await mount(source({notes: [note]}))
    el.saveNote = vi.fn(async () => true)
    await el._handleChecklistToggle({
      stopPropagation() {},
      detail: {index: 1, checked: true, total: 2},
    })
    expect(el.saveNote).toHaveBeenCalledWith({
      ...note,
      text: {...note.text, string: 'Do\n[ ] one\n[x] two'},
    })
    expect($(el, '.progress').textContent).toContain('1 of 2')
  })

  it('does not save a toggle when the boxes do not match the text', async () => {
    const note = {handle: 'n1', text: {string: '[ ] one'}}
    const el = await mount(source({notes: [note]}))
    el.saveNote = vi.fn(async () => true)
    await el._handleChecklistToggle({
      stopPropagation() {},
      detail: {index: 0, checked: true, total: 2},
    })
    expect(el.saveNote).not.toHaveBeenCalled()
  })

  it('steps through the task list', async () => {
    const el = await mount(source())
    el.order = [
      ['s0', 'S0000'],
      ['s1', 'S0001'],
      ['s2', 'S0002'],
    ]
    await el.updateComplete
    const navs = []
    el.addEventListener('nav', e => navs.push(e.detail.path))
    expect($(el, '.position').textContent).toBe('2 of 3')
    el.step(1)
    el.step(-1)
    expect(navs).toEqual(['task/S0002', 'task/S0000'])
  })

  it('shows the linked objects and the history', async () => {
    const el = await mount(source())
    el.links = [{objectType: 'family', grampsId: 'F0042', label: 'Tom & Eva'}]
    el.history = [
      {
        id: 1,
        timestamp: 100,
        created: true,
        user: {name: 'jane', full_name: 'Jane'},
        text: 'created the task',
      },
    ]
    await el.updateComplete
    expect($(el, 'a.link-chip').getAttribute('href')).toBe('/family/F0042')
    expect($(el, '.history-entry').textContent).toContain('created the task')
    expect($(el, '.history-entry').textContent).toContain('Jane')
    expect($(el, '.meta').textContent).toContain('Last changed by Jane')
  })

  it('shows viewers that the task is private', async () => {
    const el = await mount({...source(), private: true}, {canEdit: false})
    expect($(el, '#private')).not.toBeNull()
    const open = await mount(source(), {canEdit: false})
    expect($(open, '#private')).toBeNull()
  })

  it('ends editing the attachments with Done', async () => {
    const el = await mount(source({media: [{ref: 'm1'}]}))
    $(el, '#btn-edit-gallery').click()
    await el.updateComplete
    expect($(el, 'grampsjs-gallery').hasAttribute('edit')).toBe(true)
    $(el, '#btn-edit-gallery').click()
    await el.updateComplete
    expect($(el, 'grampsjs-gallery').hasAttribute('edit')).toBe(false)
  })
})

describe('GrampsjsViewTask', () => {
  it('returns to the task list after deleting, and undo to the task', () => {
    const view = Object.create(GrampsjsViewTask.prototype)
    expect(view._pathAfterDelete).toBe('tasks')
    expect(view._objectPath('S0001')).toBe('task/S0001')
  })

  it('has no edit mode', () => {
    const view = Object.create(GrampsjsViewTask.prototype)
    view._activateEditMode = vi.fn()
    view._toggleEditMode()
    expect(view._activateEditMode).not.toHaveBeenCalled()
  })
})
