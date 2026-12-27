import {describe, it, expect, vi} from 'vitest'
import {GrampsJs} from '../../src/GrampsJs.js'

describe('home person', () => {
  it('requests the selected language before translations have loaded', () => {
    const app = Object.create(GrampsJs.prototype)
    const apiGet = vi.fn(async () => ({data: []}))
    app.appState = {
      settings: {homePerson: 'I0001', lang: 'de'},
      i18n: {lang: ''},
      apiGet,
    }

    app._loadHomePersonInfo()

    const url = new URL(apiGet.mock.calls[0][0], location.origin)
    expect(url.searchParams.get('locale')).toBe('de')
  })
})
