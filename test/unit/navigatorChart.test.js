import {it, expect} from 'vitest'
import {NavigatorChart} from '../../src/charts/NavigatorChart.js'
import {layoutRelationships} from '../../src/charts/layout/relationshipLayout.js'
import {FamilyGraph} from '../../src/charts/model/FamilyGraph.js'

const childRef = (ref, frel = 'Birth', mrel = 'Birth') => ({ref, frel, mrel})

const family = (handle, father, mother, children, type = 'Married') => ({
  handle,
  gramps_id: `F_${handle}`,
  type,
  father_handle: father,
  mother_handle: mother,
  child_ref_list: children,
})

const person = (handle, extended = {}) => ({
  handle,
  gramps_id: `I_${handle}`,
  profile: {gramps_id: `I_${handle}`, name_surname: handle},
  extended: {families: [], ...extended},
})

const fFM = family('fFM', 'F', 'M', [childRef('R')])
const fRS = family('fRS', 'R', 'S', [childRef('K')], 'Unknown')
const fRT = family('fRT', 'R', 'T', [childRef('L')])
const graph = new FamilyGraph([
  person('R', {
    primary_parent_family: fFM,
    families: [fRS, fRT],
  }),
  person('F', {families: [fFM]}),
  person('M', {families: [fFM]}),
  person('S', {families: [fRS]}),
  person('T', {families: [fRT]}),
  person('K', {primary_parent_family: fRS}),
  person('L', {primary_parent_family: fRT}),
])

const size = {bboxWidth: 3000, bboxHeight: 2000}

const nodeWithKey = (chart, key) =>
  [...chart.node.querySelectorAll('.node')].find(
    node => node.__data__.key === key
  )

const click = node =>
  node.dispatchEvent(new MouseEvent('click', {bubbles: true}))

it('opens navigator actions without changing focus when a card is clicked', async () => {
  const chart = new NavigatorChart()
  const chosen = []
  const focused = []
  chart.node.addEventListener('pedigree:person-selected', e =>
    focused.push(e.detail.grampsId)
  )
  chart.update(await layoutRelationships(graph, 'R'), {
    ...size,

    choose: relative => chosen.push(relative.handle),
    focus: relative => focused.push(relative.handle),
  })
  click(nodeWithKey(chart, 'person:T'))
  expect(chosen).toEqual(['T'])
  expect(focused).toEqual([])
  nodeWithKey(chart, 'person:T').dispatchEvent(
    new MouseEvent('dblclick', {bubbles: true})
  )
  expect(focused).toEqual(['T'])
})

it('marks unseen parents and children at both limits of the navigator', async () => {
  const chart = new NavigatorChart()
  const partial = new FamilyGraph([
    person('R', {primary_parent_family: fFM, families: [fRS]}),
    person('S', {families: [fRS]}),
  ])
  chart.update(await layoutRelationships(partial, 'R'), {
    ...size,
  })
  const card = nodeWithKey(chart, 'person:R')
  expect(card.querySelector('.branch-parents')).toBeTruthy()
  expect(card.querySelector('.branch-children')).toBeTruthy()
  expect(card.querySelector('.branch-partner')).toBeNull()
  chart.update(await layoutRelationships(graph, 'R'), {
    ...size,
  })
  expect(
    nodeWithKey(chart, 'person:R').querySelector('.branch-hint')
  ).toBeNull()
})

it('keeps the standard add button separate from navigator selection', async () => {
  const chart = new NavigatorChart()
  const events = []
  chart.node.addEventListener('add-new-person-relation', e =>
    events.push(e.detail.handle)
  )
  const layout = await layoutRelationships(graph, 'R')
  chart.update(layout, {...size, canEdit: true})
  expect(chart.node.querySelectorAll('.navigator-selected')).toHaveLength(0)
  expect(
    nodeWithKey(chart, 'person:R').querySelector('.person-card').style.outline
  ).toBe('')
  chart.update(layout, {
    ...size,

    selectedHandle: 'T',
    canEdit: true,
    choose: () => events.push('select'),
    focus: relative => events.push('focus:' + relative.handle),
  })
  expect(
    chart.node.querySelectorAll('.navigator-selected .navigator-focus')
  ).toHaveLength(1)
  expect(
    chart.node.querySelectorAll('.navigator-selected .add-person-btn')
  ).toHaveLength(1)
  const outline = nodeWithKey(chart, 'person:T').querySelector(
    '.person-card .navigator-outline'
  )
  expect(outline.getAttribute('rx')).toBe('10')
  expect(outline.getAttribute('stroke-dasharray')).toBe('5 4')
  expect(chart.node.querySelectorAll('.navigator-outline')).toHaveLength(1)
  const other = nodeWithKey(chart, 'person:R')
  expect(other.classList.contains('navigator-selected')).toBe(false)
  expect(other.querySelector('.navigator-focus')).toBeNull()
  expect(other.querySelector('.add-person-btn')).toBeTruthy()
  const selectedCard = nodeWithKey(chart, 'person:T')
  expect(
    selectedCard.querySelector('.navigator-focus').getAttribute('transform')
  ).toBe('translate(81,31)')
  expect(
    selectedCard.querySelector('.add-person-btn').getAttribute('transform')
  ).toBe('translate(81,-31)')
  click(selectedCard.querySelector('.add-person-btn'))
  expect(events).toEqual(['T'])
  click(nodeWithKey(chart, 'person:T').querySelector('.navigator-focus'))
  expect(events).toEqual(['T', 'focus:T'])
})

it('scales the rounded selection with small sibling cards and clears it on deselection', async () => {
  const chart = new NavigatorChart()
  const layout = await layoutRelationships(graph, 'R')
  const sibling = layout.nodes.find(n => n.handle === 'T')
  sibling.person = {...sibling.person, navigatorSibling: true}
  chart.update(layout, {...size, selectedHandle: 'T'})
  const outline = chart.node.querySelector('.navigator-outline')
  expect(outline.parentNode.getAttribute('transform')).toContain('scale(0.6)')
  expect(
    nodeWithKey(chart, 'person:T')
      .querySelector('.navigator-focus')
      .getAttribute('transform')
  ).toBe('translate(48,-2)')
  chart.update(layout, {...size})
  expect(chart.node.querySelector('.navigator-outline')).toBeNull()
})

it.each([true, false])(
  'opens the exact union in the navigator with canEdit=%s',
  async canEdit => {
    const chart = new NavigatorChart()
    const selected = []
    chart.update(await layoutRelationships(graph, 'R'), {
      ...size,

      canEdit,
      chooseFamily: family => selected.push(family.gramps_id),
    })
    for (const key of ['family:fRS', 'family:fRT'])
      click(nodeWithKey(chart, key).querySelector('.family-chip'))
    expect(selected).toEqual(['F_fRS', 'F_fRT'])
  }
)
