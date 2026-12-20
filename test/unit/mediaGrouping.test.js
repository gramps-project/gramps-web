import {describe, it, expect} from 'vitest'
import {
  REST_KEY,
  groupDataRequests,
  groupMedia,
  yearOfDate,
} from '../../src/mediaGrouping.js'

// Julian day numbers
const DAY_1889 = 2411114 // 1889-04-21
const DAY_1900 = 2415021 // 1900-01-01

const place = (handle, type, parent) => ({
  handle,
  place_type: type,
  name: {value: handle},
  placeref_list: parent ? [{ref: parent}] : [],
})

const data = {
  citations: [
    {
      handle: 'c1',
      source_handle: 's1',
      backlinks: {event: ['birth', 'marriage']},
      profile: {page: 'p. 5', source: {title: 'Book 10'}},
    },
    {
      handle: 'c2',
      source_handle: 's2',
      backlinks: {person: ['anna']},
      profile: {page: 'p. 7', source: {title: '', gramps_id: 'S2'}},
    },
  ],
  events: [
    {
      handle: 'birth',
      place: 'Main Street',
      date: {sortval: DAY_1889},
      backlinks: {person: ['karl']},
      profile: {summary: 'Birth - Karl', date: '1889-04-21'},
    },
    {
      handle: 'marriage',
      place: 'Ottawa',
      date: {sortval: DAY_1900},
      backlinks: {family: ['f1']},
      profile: {summary: 'Marriage', date: '1900'},
    },
  ],
  sources: [{handle: 's3', title: 'Book 2'}],
  families: [{handle: 'f1', father_handle: 'karl', mother_handle: 'anna'}],
  people: [
    {
      handle: 'karl',
      profile: {
        name_display: 'Webb, Karl',
        birth: {date: 'about 1889'},
        death: {},
      },
    },
    {handle: 'anna', gramps_id: 'I2', profile: {name_display: ', Anna'}},
  ],
  places: [
    place('Main Street', 'Street', 'Ottawa'),
    place('Ottawa', 'City', 'IL'),
    place('IL', 'State'),
  ],
}

const media = (handle, backlinks, props) => ({
  handle,
  desc: `Scan ${handle}`,
  backlinks,
  ...props,
})

// the titles of the folders with the handles of their media
const titles = (groupBy, ...list) =>
  groupMedia(groupBy, list, data).map(({title, items}) => [
    title,
    items.map(item => item.media.handle).join(),
  ])

describe('yearOfDate', () => {
  it('converts the Julian day number', () => {
    expect(yearOfDate({sortval: DAY_1889})).toBe(1889)
    expect(yearOfDate({sortval: DAY_1900})).toBe(1900)
    expect(yearOfDate({sortval: DAY_1900 - 1})).toBe(1899)
    expect(yearOfDate({sortval: 2451545})).toBe(2000)
  })

  it('is 0 without a date', () => {
    expect(yearOfDate({sortval: 0, text: 'unknown'})).toBe(0)
    expect(yearOfDate(undefined)).toBe(0)
  })
})

describe('groupMedia', () => {
  it('groups by the cited or directly linked source', () => {
    expect(
      titles(
        'source',
        media('x', {}),
        media('a', {citation: ['c1', 'c2']}),
        media('b', {source: ['s3']})
      )
    ).toEqual([
      ['Book 2', 'b'],
      ['Book 10', 'a'],
      ['S2', 'a'],
      ['Without source', 'x'],
    ])
  })

  it('reaches people through citations, events and families', () => {
    expect(
      titles(
        'person',
        media('a', {citation: ['c1']}),
        media('b', {person: ['anna']}),
        media('c', {event: ['birth']}),
        media('d', {family: ['f1']}),
        media('e', {place: ['Ottawa']})
      )
    ).toEqual([
      ['Anna', 'a,b,d'],
      ['Webb, Karl (1889–)', 'a,c,d'],
      ['Without person', 'e'],
    ])
  })

  it('counts a street as the city it is in', () => {
    expect(
      titles(
        'place',
        media('a', {citation: ['c1']}),
        media('b', {place: ['IL']})
      )
    ).toEqual([
      ['IL', 'b'],
      ['Ottawa', 'a'],
    ])
  })

  it('uses the date of the events only without an own date', () => {
    expect(
      titles(
        'date',
        media('a', {citation: ['c1']}),
        media('b', {citation: ['c1']}, {date: {sortval: DAY_1889}}),
        media('c', {}, {date: {sortval: 0}})
      )
    ).toEqual([
      ['1800–1899', 'a,b'],
      ['1900–1999', 'a'],
      ['Without date', 'c'],
    ])
  })

  it('groups by the own tags', () => {
    const tagged = (...names) => ({
      extended: {tags: names.map(name => ({handle: `t-${name}`, name}))},
    })
    expect(
      titles(
        'tag',
        media('a', {citation: ['c1']}, tagged('ToDo', 'Portrait')),
        media('b', {}, tagged('ToDo')),
        media('c', {citation: ['c1']}, tagged())
      )
    ).toEqual([
      ['Portrait', 'a'],
      ['ToDo', 'a,b'],
      ['Without tag', 'c'],
    ])
  })

  it('captions cited media with the page and the event', () => {
    const [folder] = groupMedia(
      'source',
      [media('a', {citation: ['c1']})],
      data
    )
    expect(folder.items[0]).toMatchObject({
      caption: 'p. 5',
      detail: 'Birth - Karl (1889-04-21)',
    })
  })

  it('previews directly linked media first', () => {
    const list = [
      media('a', {citation: ['c2']}),
      media('b', {person: ['anna']}),
    ]
    const [folder] = groupMedia('person', list, data)
    expect(folder.items.map(item => item.media.handle)).toEqual(['a', 'b'])
    expect(folder.cover.map(m => m.handle)).toEqual(['b', 'a'])
  })

  it('leaves out objects that are not available', () => {
    const [folder] = groupMedia(
      'person',
      [media('a', {person: ['gone']})],
      data
    )
    expect(folder.key).toBe(REST_KEY)
  })
})

describe('groupDataRequests', () => {
  it('requests nothing without grouping', () => {
    expect(groupDataRequests('none', 'en')).toEqual({})
  })

  it('requests nothing for tags, which come with the media', () => {
    expect(groupDataRequests('tag', 'en')).toEqual({})
  })

  it('requests what each grouping needs', () => {
    const names = groupBy => Object.keys(groupDataRequests(groupBy, 'en'))
    expect(names('source')).toEqual(['citations', 'events', 'sources'])
    expect(names('person')).toEqual([
      'citations',
      'events',
      'families',
      'people',
    ])
    expect(names('date')).toEqual(['citations', 'events'])
  })
})
