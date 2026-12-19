import {describe, it, expect} from 'vitest'

import {
  CHANGE_ADD,
  CHANGE_DELETE,
  CHANGE_UPDATE,
  describeNoteChange,
  describeSourceChange,
  lastHistoryEntry,
  objectHistoryUrl,
  taskHistory,
  userDisplayName,
} from '../../src/taskHistory.js'

// fills in %s like the components' `_`, without translating
function _(s, ...args) {
  let t = s
  for (const arg of args) {
    t = t.replace('%s', arg)
  }
  return t
}

const JANE = {name: 'Jane', full_name: 'Jane'}
const JOHN = {name: 'john', full_name: 'John'}

function task(overrides = {}) {
  return {
    _class: 'Source',
    handle: 's1',
    gramps_id: 'S1',
    title: 'Find the wedding',
    change: 1,
    private: false,
    attribute_list: [
      {type: 'Status', value: 'Open'},
      {type: 'Priority', value: '1'},
    ],
    tag_list: ['t1'],
    note_list: ['n1'],
    media_list: [],
    ...overrides,
  }
}

function update(old, now, {id = 2, user = JOHN, timestamp = 200} = {}) {
  return {
    obj_class: 'Source',
    trans_type: CHANGE_UPDATE,
    transaction_id: id,
    timestamp,
    connection: {user},
    old_data: old,
    new_data: {...now, change: 2},
  }
}

describe('describeSourceChange', () => {
  it('describes adding and deleting', () => {
    expect(describeSourceChange({trans_type: CHANGE_ADD}, _)).toEqual([
      'created the task',
    ])
    expect(describeSourceChange({trans_type: CHANGE_DELETE}, _)).toEqual([
      'deleted the task',
    ])
  })

  it('names the priorities and statuses that changed', () => {
    const now = task({
      attribute_list: [
        {type: 'Status', value: 'Done'},
        {type: 'Priority', value: '5'},
        {type: 'Assignee', value: 'alice'},
      ],
    })
    expect(describeSourceChange(update(task(), now), _)).toEqual([
      'set Status from Open to Done',
      'set Priority from High to Medium',
      'set Assignee to alice',
    ])
  })

  it('describes removed attributes, titles, tags, media and privacy', () => {
    const now = task({
      title: 'Find the wedding year',
      attribute_list: [{type: 'Status', value: 'Open'}],
      tag_list: ['t2'],
      media_list: [{ref: 'm1'}],
      private: true,
    })
    expect(
      describeSourceChange(update(task(), now), _, {
        tagNames: {t1: 'Old', t2: 'New'},
      })
    ).toEqual([
      'renamed the task to “Find the wedding year”',
      'removed Priority',
      'added the tag New',
      'removed the tag Old',
      'added an attachment',
      'made the task private',
    ])
  })

  it('names tag changes together when a tag is unknown', () => {
    const now = task({tag_list: ['t1', 'gone']})
    expect(describeSourceChange(update(task(), now), _)).toEqual([
      'changed the tags',
    ])
  })

  it('falls back to a plain edit', () => {
    expect(
      describeSourceChange(update(task(), task({author: 'X'})), _)
    ).toEqual(['edited the task'])
    expect(describeSourceChange({trans_type: CHANGE_UPDATE}, _)).toEqual([
      'edited the task',
    ])
  })
})

describe('describeNoteChange', () => {
  const note = string => ({text: {string, tags: []}})

  it('names the checklist items that were checked or unchecked', () => {
    const change = {
      trans_type: CHANGE_UPDATE,
      old_data: note('Do:\n[ ] Ask Tom\n[x] Ask Alice'),
      new_data: note('Do:\n[x] Ask Tom\n[ ] Ask Alice'),
    }
    expect(describeNoteChange(change, _)).toEqual([
      'checked “Ask Tom”',
      'unchecked “Ask Alice”',
    ])
  })

  it('calls other changes edits of the description', () => {
    const change = {
      trans_type: CHANGE_UPDATE,
      old_data: note('Do:\n[ ] Ask Tom'),
      new_data: note('Do:\n[x] Ask Tom and Eva'),
    }
    expect(describeNoteChange(change, _)).toEqual(['edited the description'])
    expect(describeNoteChange({trans_type: CHANGE_ADD}, _)).toEqual([
      'added the description',
    ])
  })

  it('ignores changes that leave the text alone', () => {
    const change = {
      trans_type: CHANGE_UPDATE,
      old_data: {...note('same'), private: false},
      new_data: {...note('same'), private: true},
    }
    expect(describeNoteChange(change, _)).toEqual([])
  })
})

describe('taskHistory', () => {
  const created = {
    obj_class: 'Source',
    trans_type: CHANGE_ADD,
    transaction_id: 1,
    timestamp: 100,
    connection: {user: JANE},
    new_data: task(),
  }
  const noteAdded = {
    obj_class: 'Note',
    trans_type: CHANGE_ADD,
    transaction_id: 1,
    timestamp: 100,
    connection: {user: JANE},
  }
  const checked = {
    obj_class: 'Note',
    trans_type: CHANGE_UPDATE,
    transaction_id: 3,
    timestamp: 300,
    connection: {user: null},
    old_data: {text: {string: '[ ] one'}},
    new_data: {text: {string: '[x] one'}},
  }
  const prio = update(
    task(),
    task({
      attribute_list: [
        {type: 'Status', value: 'Open'},
        {type: 'Priority', value: '5'},
      ],
    })
  )

  it('merges the changes of a transaction, oldest first', () => {
    const history = taskHistory(
      {sourceChanges: [prio, created], noteChanges: [checked, noteAdded]},
      _
    )
    expect(history).toEqual([
      {
        id: 1,
        timestamp: 100,
        user: JANE,
        created: true,
        text: 'created the task',
      },
      {
        id: 2,
        timestamp: 200,
        user: JOHN,
        created: false,
        text: 'set Priority from High to Medium',
      },
      {
        id: 3,
        timestamp: 300,
        user: null,
        created: false,
        text: 'checked “one”',
      },
    ])
    expect(lastHistoryEntry(history).id).toBe(3)
  })

  it('has no last entry without a history', () => {
    expect(lastHistoryEntry([])).toBeNull()
  })

  it('names users by their full name', () => {
    expect(userDisplayName(JOHN)).toBe('John')
    expect(userDisplayName({name: 'x', full_name: ''})).toBe('x')
    expect(userDisplayName(null)).toBe('')
  })

  it('asks for the data before and after each change', () => {
    expect(objectHistoryUrl('Source', 'abc')).toBe(
      '/api/transactions/history/objects/Source/abc?old=1&new=1'
    )
  })
})
