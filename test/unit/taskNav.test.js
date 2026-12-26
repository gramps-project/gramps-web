import {describe, it, expect, beforeEach} from 'vitest'

import {
  TASK_ORDER_KEY,
  loadTaskOrder,
  saveTaskOrder,
  taskNeighbours,
} from '../../src/taskNav.js'

describe('task order', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  const tasks = [
    {handle: 'a', gramps_id: 'S1'},
    {handle: 'b', gramps_id: 'S2'},
    {handle: 'c', gramps_id: 'S3'},
  ]

  it('keeps the order of the list for the session', () => {
    saveTaskOrder(tasks)
    expect(loadTaskOrder()).toEqual([
      ['a', 'S1'],
      ['b', 'S2'],
      ['c', 'S3'],
    ])
  })

  it('has no order without a saved list or with a broken one', () => {
    expect(loadTaskOrder()).toEqual([])
    sessionStorage.setItem(TASK_ORDER_KEY, '{broken')
    expect(loadTaskOrder()).toEqual([])
    sessionStorage.setItem(TASK_ORDER_KEY, '[["a", "S1"], 3, ["b"]]')
    expect(loadTaskOrder()).toEqual([['a', 'S1']])
  })

  it('survives storage that throws', () => {
    const broken = {
      setItem() {
        throw new Error('full')
      },
      getItem() {
        throw new Error('blocked')
      },
    }
    expect(() => saveTaskOrder(tasks, broken)).not.toThrow()
    expect(loadTaskOrder(broken)).toEqual([])
  })

  it('finds the neighbours of a task', () => {
    saveTaskOrder(tasks)
    const order = loadTaskOrder()
    expect(taskNeighbours(order, 'b')).toEqual({
      position: 2,
      total: 3,
      prev: 'S1',
      next: 'S3',
    })
    expect(taskNeighbours(order, 'a')).toMatchObject({prev: null, next: 'S2'})
    expect(taskNeighbours(order, 'c')).toMatchObject({prev: 'S2', next: null})
  })

  it('has no neighbours for a task outside the list', () => {
    expect(taskNeighbours([['a', 'S1']], 'x')).toEqual({
      position: 0,
      total: 1,
      prev: null,
      next: null,
    })
  })
})
