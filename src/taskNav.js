/*
The order of the task list as it was last filtered and sorted, kept for the
session, so that the page of a task can step to the previous and next task.
*/

export const TASK_ORDER_KEY = 'grampsjs-task-order'

function sessionStore() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

// Keeps the order of the tasks as [[handle, gramps_id]]
export function saveTaskOrder(tasks, storage = sessionStore()) {
  try {
    storage?.setItem(
      TASK_ORDER_KEY,
      JSON.stringify(tasks.map(task => [task.handle, task.gramps_id]))
    )
  } catch {
    // storage may be full or blocked; the page then has no neighbours
  }
}

// the kept order, or [] if there is none
export function loadTaskOrder(storage = sessionStore()) {
  try {
    const order = JSON.parse(storage?.getItem(TASK_ORDER_KEY) ?? '[]')
    return Array.isArray(order)
      ? order.filter(
          entry =>
            Array.isArray(entry) &&
            typeof entry[0] === 'string' &&
            typeof entry[1] === 'string'
        )
      : []
  } catch {
    return []
  }
}

/**
 * The place of the task in the order as {position, total, prev, next}:
 * position counts from 1 and is 0 for a task that isn't in it; prev and
 * next are the Gramps IDs of the neighbours, or null at either end.
 */
export function taskNeighbours(order, handle) {
  const index = order.findIndex(([h]) => h === handle)
  if (index === -1) {
    return {position: 0, total: order.length, prev: null, next: null}
  }
  return {
    position: index + 1,
    total: order.length,
    prev: index > 0 ? order[index - 1][1] : null,
    next: index < order.length - 1 ? order[index + 1][1] : null,
  }
}
