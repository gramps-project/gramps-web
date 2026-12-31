import {it, expect, vi} from 'vitest'
import {
  extendPedigree,
  branchHints,
} from '../../src/charts/model/extendedPedigree.js'

const family = (father, mother, ...kids) => ({
  father_handle: father,
  mother_handle: mother,
  child_ref_list: kids.map(ref => ({ref})),
})
const person = (handle, parents, ...families) => ({
  handle,
  gramps_id: handle,
  extended: {primary_parent_family: parents, families},
})
const root = person('R', family('A', 'B', 'R', 'S'), family('R', 'P', 'D'))
const data = [root, person('A', family('G', null, 'A', 'U')), person('G')]

it('keeps sibling families collapsed and shows only the visible child’s co-parent', async () => {
  const get = vi.fn(async () => ({
    data: [person('S', null, family('S', 'X', 'Y')), person('U'), person('P')],
  }))
  const result = await extendPedigree(
    {data: [...data, person('D')]},
    'R',
    'uk',
    get,
    () => true
  )
  expect(get).toHaveBeenCalledTimes(1)
  expect(get.mock.calls[0][0]).toContain('handles=S,U,P&locale=uk')
  const sibling = result.data.find(p => p.handle === 'S')
  expect(sibling.navigatorSibling).toBe(true)
  expect(result.data.find(p => p.handle === 'P').navigatorSibling).toBe(false)
  expect(branchHints(sibling, new Set(result.data.map(p => p.handle)))).toEqual(
    {partner: true, children: true, parents: false}
  )
})
it('does not expand above the visible boundary', async () => {
  const get = vi.fn()
  await extendPedigree(
    {data: [person('A', family('G', null, 'A', 'U'))]},
    'A',
    'en',
    get,
    () => true
  )
  expect(get).not.toHaveBeenCalled()
})

it.each([1, 2, 3])(
  'limits the tree to %i descendant generations even with extra API results',
  async limit => {
    const people = ['R', 'C', 'G', 'GG'].map((handle, index, list) =>
      person(
        handle,
        null,
        family(handle, null, ...list.slice(index + 1, index + 2))
      )
    )
    const result = await extendPedigree(
      {data: people},
      'R',
      'uk',
      vi.fn(),
      () => true,
      limit
    )
    expect(result.data.map(p => p.handle)).toEqual(
      ['R', 'C', 'G', 'GG'].slice(0, limit + 1)
    )
    expect(
      branchHints(result.data.at(-1), new Set(result.data.map(p => p.handle)))
        .children
    ).toBe(limit < 3)
  }
)

it.each([1, 2])(
  'opens the partner pedigree to the same limit of %i',
  async limit => {
    const records = [
      person('P', family('M', 'F', 'P', 'S'), family('P', 'Other', 'X')),
      person('M', family('G', null, 'M', 'U')),
      person('F'),
      person('S', null, family('S', 'Z', 'Y')),
      person('G', family('GG', null, 'G')),
      person('U'),
    ]
    const get = vi.fn(async url => {
      const handles = new URL(url, 'http://localhost').searchParams
        .get('handles')
        .split(',')
      return {data: records.filter(p => handles.includes(p.handle))}
    })
    const result = await extendPedigree(
      {data: [person('R', null, family('R', 'P', 'D')), person('D')]},
      'R',
      'uk',
      get,
      () => true,
      1,
      limit
    )
    expect(result.data.map(p => p.handle)).toEqual([
      'R',
      'D',
      'P',
      'M',
      'F',
      'S',
      ...(limit === 2 ? ['G', 'U'] : []),
    ])
    expect(result.data.find(p => p.handle === 'S').navigatorSibling).toBe(true)
    expect(result.data.find(p => p.handle === 'M').navigatorSibling).toBe(false)
    expect(get).toHaveBeenCalledTimes(limit + 1)
  }
)
it('includes a sole partner even without shared children', async () => {
  const get = vi.fn(async () => ({data: [person('P')]}))
  const result = await extendPedigree(
    {data: [person('R', null, family('R', 'P'))]},
    'R',
    'uk',
    get,
    () => true,
    1,
    2
  )
  expect(result.data.map(p => p.handle)).toEqual(['R', 'P'])
})

it('ignores late sibling data after switching back to the ancestor tree', async () => {
  const {GrampsjsViewTree} = await import('../../src/views/GrampsjsViewTree.js')
  const view = new GrampsjsViewTree()
  const apiGet = vi.fn().mockResolvedValueOnce({data})
  let finish
  apiGet.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve
    })
  )
  view.appState = {apiGet, settings: {}, i18n: {lang: 'uk'}}
  view._chart = 'navigator'
  view.grampsId = 'R'
  const pending = view._fetchData('navigator')
  await vi.waitFor(() => expect(apiGet).toHaveBeenCalledTimes(2))
  expect(apiGet.mock.calls[1][0]).toContain('locale=uk')
  view._chart = 'ancestor'
  apiGet.mockResolvedValueOnce({data})
  await view._fetchData('ancestor')
  finish({data: [person('S')]})
  await pending
  expect(apiGet).toHaveBeenCalledTimes(3)
  expect(view._data).toEqual(data)
  expect(view._loadedUrl).toBe('ancestor')
})

it('reloads only the requested partner generations when toggling the checkbox', async () => {
  const {GrampsjsViewTree} = await import('../../src/views/GrampsjsViewTree.js')
  const view = new GrampsjsViewTree()
  const parents = family('F', 'M', 'P', 'S')
  const couple = family('R', 'P', 'D')
  const apiGet = vi.fn(async url => {
    if (url.includes('handles=P')) return {data: [person('P', parents, couple)]}
    if (url.includes('handles='))
      return {data: [person('F'), person('M'), person('S')]}
    return {data: [person('R', null, couple), person('D')]}
  })
  view.appState = {apiGet, settings: {}, i18n: {lang: 'en'}}
  view._chart = 'navigator'
  view.grampsId = 'R'
  const handles = () => view._data.map(p => p.handle)
  for (const expand of [true, false, true]) {
    if (apiGet.mock.calls.length)
      view.appState.settings.navigatorChartExpandPartner = expand
    const calls = apiGet.mock.calls.length
    view._fetchIfNeeded()
    await vi.waitFor(() => expect(view.loading).toBe(false))
    expect(handles()).toEqual(
      expand ? ['R', 'D', 'P', 'F', 'M', 'S'] : ['R', 'D', 'P']
    )
    const partner = view._data.find(p => p.handle === 'P')
    expect(branchHints(partner, new Set(handles())).parents).toBe(!expand)
    view._fetchIfNeeded()
    expect(apiGet).toHaveBeenCalledTimes(calls + (expand ? 3 : 2))
  }
})
