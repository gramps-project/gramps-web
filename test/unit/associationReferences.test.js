import {describe, it, expect, afterEach} from 'vitest'
import '../../src/components/GrampsjsPerson.js'

const mounted = []
async function mount(props) {
  const el = document.createElement('grampsjs-person')
  Object.assign(el, {
    appState: {i18n: {lang: 'en', strings: {}}, permissions: {}},
    data: {},
    ...props,
  })
  document.body.appendChild(el)
  mounted.push(el)
  await el.updateComplete
  return el
}
afterEach(() => mounted.splice(0).forEach(e => e.remove()))

describe('assoc refs smoke', () => {
  it('renders incoming associations', async () => {
    const data = {
      handle: 'h1',
      gramps_id: 'I0001',
      primary_name: {first_name: 'John', surname_list: []},
      alternate_names: [],
      person_ref_list: [{_class: 'PersonRef', ref: 'h2', rel: 'Friend'}],
      extended: {
        people: [
          {
            handle: 'h2',
            gramps_id: 'I0002',
            primary_name: {first_name: 'Jane', surname_list: []},
          },
        ],
        backlinks: {
          person: [
            {
              handle: 'h3',
              gramps_id: 'I0003',
              primary_name: {first_name: 'Bob', surname_list: []},
              person_ref_list: [
                {_class: 'PersonRef', ref: 'h1', rel: 'Godparent'},
              ],
            },
          ],
        },
      },
    }
    const el = await mount({data, edit: false})
    const items = [...el.shadowRoot.querySelectorAll('grampsjs-associations')]
    console.log('num assoc components', items.length)
    // find all md-list-item in shadow (including nested? shadow not deep automatically)
    const assocEls = [
      ...el.shadowRoot.querySelectorAll('grampsjs-associations'),
    ]
    expect(assocEls.length).toBe(2)
    expect(
      assocEls[0].shadowRoot?.querySelectorAll('md-list-item').length
    ).toBe(1)
    expect(
      assocEls[1].shadowRoot?.querySelectorAll('md-list-item').length
    ).toBe(1)
    expect(assocEls[1].shadowRoot?.textContent).toContain('Godparent')
  })
})
