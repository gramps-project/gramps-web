import {describe, it, expect, vi} from 'vitest'
import '../../src/views/GrampsjsViewPerson.js'

describe('person timeline', () => {
  it('requests family events without fuzzy lifetime bounds', async () => {
    const view = document.createElement('grampsjs-view-person')
    const marriage = {handle: 'marriage', type: 'Marriage'}
    const apiGet = vi.fn().mockResolvedValue({data: [marriage]})
    view.appState = {i18n: {lang: 'en'}, apiGet}
    view._data = {handle: 'person'}

    view._fetchTimeline()
    await vi.waitFor(() => expect(view._timelineData).toEqual([marriage]))
    const url = new URL(apiGet.mock.calls[0][0], 'https://example.test')
    expect(url.searchParams.get('first')).toBe('false')
    expect(url.searchParams.get('last')).toBe('false')
  })
})
