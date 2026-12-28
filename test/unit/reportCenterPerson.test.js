import {describe, it, expect, afterEach, vi} from 'vitest'
import '../../src/components/GrampsjsReportOptions.js'
import {reportTexts} from '../../src/util.js'

const people = ['I0001\tDoe, Jane', 'I0002\tSmith, John', 'I0003\t']

// the backend sorts the options by name
const relGraph = {
  arrow: 'd',
  filter: 1,
  inc_id: 0,
  pid: 'I0001',
}

const relGraphHelp = {
  arrow: ['', 'Arrow', ['d\t\tDescendants', 'a\t\tAncestors']],
  filter: [
    '',
    'Filter',
    ['0\tEntire Database', '1\tDescendants of Doe, Jane', '2\tMy filter'],
  ],
  inc_id: ['', 'IDs', ['0\tNo', '1\tYes']],
  pid: ['', 'The center person', people],
}

const relGraphFilters = {
  filter: ['Entire Database', 'Descendants of %s', 'My filter'],
}

async function makeElement({
  dict = relGraph,
  help = relGraphHelp,
  filterNames = relGraphFilters,
  settings = {},
  strings = {},
} = {}) {
  const el = document.createElement('grampsjs-report-options')
  el.appState = {i18n: {strings: {}, lang: 'en'}, settings}
  el.optionsDict = dict
  el.optionsHelp = help
  el.optionsFilterNames = filterNames
  el.strings = strings
  document.body.appendChild(el)
  await el.updateComplete
  return el
}

const select = (el, id) => el.renderRoot.querySelector(`#${id}`)
const labels = (el, id = 'filter') =>
  [...select(el, id).querySelectorAll('[slot=headline]')].map(
    item => item.textContent
  )

async function choose(el, id, value) {
  el._handleSelect({target: {id, value}})
  await el.updateComplete
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('position of the center person', () => {
  it('is right above the filter that depends on it', async () => {
    const el = await makeElement()
    expect(el._optionKeys()).to.deep.equal(['arrow', 'pid', 'filter', 'inc_id'])
  })

  it('applies to the center family', async () => {
    const el = await makeElement({
      dict: {a: 'x', family_id: 'F0001', filter: 0, z: 'x'},
    })
    expect(el._optionKeys()).to.deep.equal(['a', 'family_id', 'filter', 'z'])
  })

  it('does not change without a filter or a center person', async () => {
    const noFilter = await makeElement({dict: {a: 'x', pid: 'I0001', z: 'x'}})
    expect(noFilter._optionKeys()).to.deep.equal(['a', 'pid', 'z'])
    const noPerson = await makeElement({dict: {a: 'x', filter: 0, z: 'x'}})
    expect(noPerson._optionKeys()).to.deep.equal(['a', 'filter', 'z'])
  })
})

describe('default center person', () => {
  it('is the home person', async () => {
    const el = await makeElement({settings: {homePerson: 'I0002'}})
    expect(el._options.pid).to.equal('I0002')
  })

  it.each([undefined, null, '', 'I9999'])(
    'is the default of the backend if the home person is %s',
    async homePerson => {
      const el = await makeElement({settings: {homePerson}})
      expect(el._options.pid).to.equal('I0001')
    }
  )

  it('is the home person in a report without a filter', async () => {
    const el = await makeElement({
      dict: {pid: 'I0001'},
      filterNames: {},
      settings: {homePerson: 'I0002'},
    })
    expect(el._options.pid).to.equal('I0002')
  })

  it('matches the filter names of an older backend', async () => {
    const el = await makeElement({
      filterNames: {},
      settings: {homePerson: 'I0002'},
    })
    expect(el._options.pid).to.equal('I0001')
    expect(labels(el)[1]).to.equal('Descendants of Doe, Jane')
  })

  it('is the default of the backend for a report on a family', async () => {
    const el = await makeElement({
      dict: {pid: 'F0001'},
      help: {pid: ['', 'The center family', ['F0001:\tA, B', 'F0002:\tC, D']]},
      settings: {homePerson: 'I0002'},
    })
    expect(el._options.pid).to.equal('F0001')
  })
})

describe('filter names', () => {
  it('contain the default center person', async () => {
    const el = await makeElement({settings: {homePerson: 'I0002'}})
    expect(labels(el)).to.deep.equal([
      'Entire Database',
      'Descendants of Smith, John',
      'My filter',
    ])
  })

  it('follow the center person and keep the selected filter', async () => {
    const el = await makeElement()
    const refresh = vi.fn()
    select(el, 'filter').updateValueAndDisplayText = refresh
    await choose(el, 'pid', 'I0002')
    expect(labels(el)[1]).to.equal('Descendants of Smith, John')
    expect(el._options.filter).to.equal('1')
    expect(refresh).toHaveBeenCalled()
  })

  it('contain the ID of a person without a name', async () => {
    const el = await makeElement()
    await choose(el, 'pid', 'I0003')
    expect(labels(el)[1]).to.equal('Descendants of I0003')
  })

  it('insert names with special replacement patterns as they are', async () => {
    const el = await makeElement({
      help: {
        ...relGraphHelp,
        pid: ['', 'The center person', ["I0001\tA $& $' %s B"]],
      },
    })
    expect(labels(el)[1]).to.equal("Descendants of A $& $' %s B")
  })

  it('are translated before the person is inserted', async () => {
    const el = await makeElement({
      strings: {'Descendants of %s': 'Nachkommen von %s'},
    })
    expect(labels(el)[1]).to.equal('Nachkommen von Doe, Jane')
  })

  it.each([
    ['Doe, A, Roe, B', 'Doe, A, Roe, B (F0001)'],
    [', Roe, B', 'Roe, B (F0001)'],
    ['Doe, A, ', 'Doe, A (F0001)'],
    [', ', 'F0001'],
  ])('contain the center family "%s"', async (names, expected) => {
    const el = await makeElement({
      dict: {family_id: 'F0001', filter: 0},
      help: {
        family_id: ['', 'The center family', [`F0001:\t${names}`]],
        filter: ['', 'Filter', ['0\tX and Y', '1\tFamilies of X and Y']],
      },
      filterNames: {filter: ['%s', 'Descendant Families of %s']},
    })
    expect(labels(el)).to.deep.equal([
      expected,
      `Descendant Families of ${expected}`,
    ])
  })

  it('stay as they are from an older backend', async () => {
    const el = await makeElement({filterNames: {}})
    await choose(el, 'pid', 'I0002')
    expect(labels(el)[1]).to.equal('Descendants of Doe, Jane')
  })

  it('are translated together with the texts of the report', () => {
    expect(
      reportTexts({
        options_filter_names: {filter: ['%s', 'Ancestors of %s', '']},
      })
    ).to.deep.equal(['Ancestors of %s'])
  })
})
