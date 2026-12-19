import {describe, it, expect, beforeEach, vi} from 'vitest'

const tree = vi.hoisted(() => ({id: 'tree1'}))

vi.mock('../../src/api.js', () => ({getTreeId: () => tree.id}))

const {DEFAULT_TASK_VIEW_SETTINGS, loadTaskViewSettings, saveTaskViewSettings} =
  await import('../../src/taskViewSettings.js')

beforeEach(() => {
  localStorage.clear()
  tree.id = 'tree1'
})

describe('task view settings', () => {
  it('defaults to the list, hiding done tasks after 14 days', () => {
    expect(loadTaskViewSettings()).toEqual({
      view: 'list',
      hideDone: true,
      hideDoneDays: 14,
      collapsed: [],
    })
  })

  it('stores the settings per tree', () => {
    const settings = {
      view: 'board',
      hideDone: false,
      hideDoneDays: 30,
      collapsed: ['status:Done', 'priority:High'],
    }
    expect(saveTaskViewSettings(settings)).toBe(true)
    expect(loadTaskViewSettings()).toEqual(settings)
    tree.id = 'tree2'
    expect(loadTaskViewSettings()).toEqual(DEFAULT_TASK_VIEW_SETTINGS)
  })

  it('replaces invalid stored values with the defaults', () => {
    localStorage.setItem(
      'grampsjs_task_view',
      JSON.stringify({
        tree1: {view: 'grid', hideDone: 'yes', hideDoneDays: 3, collapsed: [1]},
      })
    )
    expect(loadTaskViewSettings()).toEqual(DEFAULT_TASK_VIEW_SETTINGS)
    localStorage.setItem('grampsjs_task_view', 'not json')
    expect(loadTaskViewSettings()).toEqual(DEFAULT_TASK_VIEW_SETTINGS)
  })

  it('reports a failed write', () => {
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(saveTaskViewSettings({view: 'board'})).toBe(false)
    spy.mockRestore()
  })
})
