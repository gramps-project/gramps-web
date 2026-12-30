import {afterEach, describe, expect, it, vi} from 'vitest'
import {displayProfile, nameText, personName} from '../../src/personName.js'
import {FamilyGraph} from '../../src/charts/model/FamilyGraph.js'

function configure(value) {
  vi.stubGlobal('grampsjsConfig', {groupPatronymicsWithGivenName: value})
}

function example(origin = 'Patronymic') {
  return {
    handle: 'p',
    gramps_id: 'I1',
    primary_name: {
      first_name: 'Іван',
      surname_list: [
        {surname: 'Коваль'},
        {surname: 'Петрович', origintype: origin},
      ],
    },
    profile: {name_given: 'Іван', name_surname: 'Коваль Петрович'},
  }
}

describe('groupPatronymicsWithGivenName', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([undefined, false, 'false'])('keeps the default for %s', value => {
    configure(value)
    const person = example()
    expect(displayProfile(person)).toBe(person.profile)
    expect(nameText(person.primary_name)).toBe('Іван Коваль Петрович')
  })

  it('keeps the patronymic with the given name in both orders', () => {
    configure(true)
    const person = example()
    expect(personName(person)).toBe('Іван Петрович Коваль')
    expect(personName(person, {surnameFirst: true})).toBe(
      'Коваль, Іван Петрович'
    )
    expect(nameText(person.primary_name)).toBe('Іван Петрович Коваль')
  })

  it('preserves prefixes, connectors and suffixes with a matronymic', () => {
    configure(true)
    expect(
      nameText({
        first_name: 'A',
        surname_list: [
          {prefix: 'de', surname: 'B', connector: 'y'},
          {surname: 'C'},
          {surname: 'D', origintype: 'Matronymic'},
        ],
        suffix: 'Jr.',
      })
    ).toBe('A D de B y C Jr.')
  })

  it('leaves profile-only and unmarked names alone', () => {
    configure(true)
    const person = example('Inherited')
    expect(displayProfile(person)).toBe(person.profile)
    expect(displayProfile({profile: person.profile})).toBe(person.profile)
  })

  it('does not repeat a patronymic when the family name is absent', () => {
    configure(true)
    const person = example()
    person.primary_name.surname_list.shift()
    expect(personName(person)).toBe('Іван Петрович …')
  })

  it('uses the same chart profile for both lookups without modifying input', () => {
    configure(true)
    const person = example()
    const graph = new FamilyGraph([person])
    expect(graph.person('p')).toBe(graph.personByGrampsId('I1'))
    expect(graph.person('p').profile).toEqual({
      name_given: 'Іван Петрович',
      name_surname: 'Коваль',
    })
    expect(person).toEqual(example())
  })
})
