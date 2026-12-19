import {describe, it, expect} from 'vitest'

import {
  backlinkLinks,
  citationsUrl,
  citingLinks,
  htmlText,
  noteLinks,
  parseObjectPath,
  ownObjects,
  taskLinks,
} from '../../src/taskLinks.js'

describe('parseObjectPath', () => {
  it('reads the type and Gramps ID of object pages', () => {
    expect(parseObjectPath('/family/F0042')).toEqual({
      objectType: 'family',
      grampsId: 'F0042',
    })
    expect(parseObjectPath('https://tree.example.org/person/I0001')).toEqual({
      objectType: 'person',
      grampsId: 'I0001',
    })
  })

  it('ignores other links', () => {
    expect(parseObjectPath('gramps://Person/handle/abc')).toBeNull()
    expect(parseObjectPath('https://example.org/')).toBeNull()
    expect(parseObjectPath('/settings/user')).toBeNull()
    expect(parseObjectPath('/person/I1/edit')).toBeNull()
  })
})

describe('noteLinks', () => {
  it('lists each linked object once, in order, labelled by its link text', () => {
    const html = `<p>- Couple: <a href="/family/F0042">Family Tom &amp; Eva</a><br>
[ ] 1. <a href="/event/E0042">Wedding, <b>1 August</b></a><br>
<a href="https://example.org">elsewhere</a>
<a href="gramps://Event/handle/gone">deleted</a>
<a href="/family/F0042">again</a></p>`
    expect(noteLinks(html)).toEqual([
      {objectType: 'family', grampsId: 'F0042', label: 'Family Tom & Eva'},
      {objectType: 'event', grampsId: 'E0042', label: 'Wedding, 1 August'},
    ])
  })

  it('has no links without HTML', () => {
    expect(noteLinks('')).toEqual([])
    expect(noteLinks(undefined)).toEqual([])
  })

  it('decodes entities', () => {
    expect(htmlText('a&#39;b &quot;c&quot; &#x263A; &nbsp;d')).toBe(
      'a\'b "c" ☺ d'
    )
  })
})

describe('backlinks', () => {
  const backlinks = {
    note: [{gramps_id: 'N0042', text: {string: '\nAsk the family\nmore'}}],
    person: [
      {
        gramps_id: 'I0001',
        primary_name: {first_name: 'Irma', surname_list: [{surname: 'Grey'}]},
      },
    ],
    event: [{gramps_id: 'E1', type: 'Marriage', description: 'Wedding'}],
    citation: [{gramps_id: 'C1', page: 'p. 3'}],
  }

  it('labels the objects that point to the task', () => {
    const links = backlinkLinks(backlinks, {skip: ['citation']})
    expect(links.map(l => [l.objectType, l.grampsId])).toEqual([
      ['person', 'I0001'],
      ['event', 'E1'],
      ['note', 'N0042'],
    ])
    expect(links.find(l => l.grampsId === 'N0042').label).toBe('Ask the family')
    expect(links.find(l => l.grampsId === 'E1').label).toBe('Marriage: Wedding')
    expect(links[0].label).toContain('Irma')
  })

  it('lists the objects citing the task through its citations', () => {
    const citations = [
      {
        gramps_id: 'C1',
        extended: {backlinks: {event: [{gramps_id: 'E9', type: 'Birth'}]}},
      },
      {gramps_id: 'C2', page: 'p. 4', extended: {backlinks: {}}},
    ]
    expect(citingLinks(citations)).toEqual([
      {objectType: 'event', grampsId: 'E9', label: 'Birth'},
      {objectType: 'citation', grampsId: 'C2', label: 'p. 4'},
    ])
  })

  it('asks for the citations of exactly this source', () => {
    const url = citationsUrl('S0042')
    const rules = JSON.parse(decodeURIComponent(/rules=([^&]*)/.exec(url)[1]))
    expect(rules.rules[0]).toEqual({
      name: 'RegExpSourceIdOf',
      values: ['^S0042$'],
      regex: true,
    })
    expect(url).toContain('extend=backlinks')
  })

  it('merges the links, description first, without duplicates', () => {
    const a = {objectType: 'event', grampsId: 'E1', label: 'A'}
    const b = {objectType: 'note', grampsId: 'N1', label: 'B'}
    const c = {objectType: 'event', grampsId: 'E1', label: 'C'}
    expect(taskLinks({description: [a], citing: [c], backlinks: [b]})).toEqual([
      a,
      b,
    ])
  })

  it("leaves out the task's own notes and the task itself", () => {
    const task = {
      gramps_id: 'S0042',
      note_list: ['n1'],
      extended: {
        notes: [
          {handle: 'n1', gramps_id: 'N0042'},
          {handle: 'n2', gramps_id: 'N2'},
        ],
      },
    }
    const own = ownObjects(task)
    expect(own).toEqual([
      {objectType: 'source', grampsId: 'S0042'},
      {objectType: 'note', grampsId: 'N0042'},
    ])
    const note = {objectType: 'note', grampsId: 'N0042', label: 'Ask'}
    const self = {objectType: 'source', grampsId: 'S0042', label: 'Task'}
    const other = {objectType: 'note', grampsId: 'N2', label: 'Other'}
    expect(
      taskLinks({description: [self], backlinks: [note, other], own})
    ).toEqual([other])
    expect(ownObjects(undefined)).toEqual([])
  })
})
