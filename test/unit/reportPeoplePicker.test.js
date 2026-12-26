import {describe, it, expect, afterEach, vi} from 'vitest'
import {fireEvent} from '../../src/util.js'
import '../../src/views/GrampsjsViewReport.js'

const familyLines = {
  id: 'familylines_graph',
  name: 'Family Lines Graph',
  description: '',
  options_dict: {gidlist: '', maxparents: 50},
  options_help: {
    gidlist: ['', 'People of interest are used as a starting point', ''],
    maxparents: ['', 'The maximum number of ancestors', 'A number'],
  },
  options_labels: {gidlist: 'People of interest'},
  options_types: {gidlist: 'PersonListOption', maxparents: 'NumberOption'},
}

// the same report from a backend that does not send the option types
const {options_types: _types, ...untyped} = familyLines
const untypedReport = {...untyped, id: 'untyped_report'}

const person = grampsId => ({
  object_type: 'person',
  handle: `handle-${grampsId}`,
  object: {
    handle: `handle-${grampsId}`,
    gramps_id: grampsId,
    profile: {name_given: grampsId, name_surname: 'Doe'},
  },
})

async function flush(view) {
  await new Promise(resolve => {
    setTimeout(resolve)
  })
  await view.updateComplete
  await form(view)?.updateComplete
  await picker(view)?.updateComplete
}

const form = view => view.renderRoot.querySelector('grampsjs-report-options')
const picker = view =>
  form(view)?.renderRoot.querySelector('grampsjs-form-select-object-list')
const selector = view =>
  picker(view).renderRoot.querySelector('grampsjs-form-select-object')
const list = view =>
  picker(view).renderRoot.querySelector('grampsjs-form-object-list')

async function openReport(report = familyLines) {
  const reports = {
    [familyLines.id]: familyLines,
    [untypedReport.id]: untypedReport,
  }
  const view = document.createElement('grampsjs-view-report')
  view.appState = {
    i18n: {strings: {}, lang: 'en'},
    permissions: {},
    settings: {},
    apiGet: vi.fn(async url => ({data: reports[url.split('/').pop()]})),
    apiPost: vi.fn(async () => ({error: 'not generated in tests'})),
  }
  view.reportId = report.id
  view.active = true
  document.body.appendChild(view)
  await flush(view)
  return view
}

// Selects a person as the dialog of the picker does
async function pick(view, grampsId) {
  fireEvent(
    selector(view).renderRoot.querySelector('grampsjs-object-picker-dialog'),
    'select-object:selected',
    person(grampsId)
  )
  await flush(view)
}

async function remove(view, index) {
  list(view).selectedIndex = index
  list(view)._handleDelete()
  await flush(view)
}

const sentOptions = view =>
  JSON.parse(
    new URL(view._getQueryUrl(), 'http://localhost').searchParams.get('options')
  )

describe('list of people in a report option', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('are chosen with a picker instead of a text field', async () => {
    const view = await openReport()
    expect(picker(view).objectType).to.equal('person')
    expect(picker(view).multiple).to.equal(true)
    expect(form(view).renderRoot.querySelector('md-filled-text-field#gidlist'))
      .to.be.null
    expect(
      form(view).renderRoot.querySelector('md-filled-text-field').id
    ).to.equal('maxparents')
  })

  it('are sent as Gramps IDs separated by spaces', async () => {
    const view = await openReport()
    await pick(view, 'I0001')
    expect(sentOptions(view).gidlist).to.equal('I0001')
    await pick(view, 'I0002')
    expect(sentOptions(view).gidlist).to.equal('I0001 I0002')
  })

  it('are sent once when picked twice', async () => {
    const view = await openReport()
    await pick(view, 'I0001')
    await pick(view, 'I0001')
    expect(sentOptions(view).gidlist).to.equal('I0001')
  })

  it('are no longer sent once removed', async () => {
    const view = await openReport()
    await pick(view, 'I0001')
    await pick(view, 'I0002')
    await remove(view, 0)
    expect(sentOptions(view).gidlist).to.equal('I0002')
    await pick(view, 'I0003')
    expect(sentOptions(view).gidlist).to.equal('I0002 I0003')
  })

  it('stay selected when another option changes', async () => {
    const view = await openReport()
    await pick(view, 'I0001')
    const field = form(view).renderRoot.querySelector('#maxparents')
    field.value = '0'
    field.dispatchEvent(new Event('input'))
    await flush(view)
    expect(sentOptions(view)).to.include({gidlist: 'I0001', maxparents: '0'})
    expect(list(view).objects).to.have.length(1)
  })

  it('start empty again after opening another report', async () => {
    const view = await openReport()
    await pick(view, 'I0001')
    view.reportId = untypedReport.id
    await flush(view)
    view.reportId = familyLines.id
    await flush(view)
    expect(view._options.gidlist).to.equal('')
    expect(list(view).objects).to.deep.equal([])
  })
})

describe('list of people without option types', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('keeps the text field', async () => {
    const view = await openReport(untypedReport)
    expect(picker(view)).to.be.null
    expect(form(view).renderRoot.querySelector('md-filled-text-field#gidlist'))
      .not.to.be.null
  })
})
