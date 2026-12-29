import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'

import {getMapLayerSettings} from '../../src/api.js'
import {
  registerMapLayer,
  registerPlugin,
  setTranslations,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {GrampsjsViewMap} from '../../src/views/GrampsjsViewMap.js'

const XYZ = 'https://tiles.example.org/{z}/{x}/{y}.png'
const HANDLE = 'plugin-map:maps/cadastre'

const CADASTRE = {
  name: 'cadastre',
  title: 'Cadastre',
  url: XYZ,
  attribution: 'State',
  bounds: [13, 46, 16, 48],
}

// MapLibre's LngLatBounds as the view reads it
const bounds = (west, south, east, north) => ({
  getWest: () => west,
  getSouth: () => south,
  getEast: () => east,
  getNorth: () => north,
})

function makeView() {
  const view = new GrampsjsViewMap()
  view.appState = {
    i18n: {lang: 'en', strings: {}},
    apiGet: vi.fn().mockResolvedValue({data: []}),
    dbInfo: {},
  }
  view._bounds = bounds(14, 47, 15, 47.5)
  view._zoom = 14
  return view
}

const pluginOverlays = view =>
  view
    ._getOverlaysForLayerSwitcher()
    .filter(overlay => overlay.handle.startsWith('plugin-map:'))

beforeEach(() => {
  localStorage.removeItem('grampsjs_map_layers')
  registerPlugin('maps')
})

afterEach(() => {
  unregisterPlugin('maps')
  vi.restoreAllMocks()
})

describe('map view plugin layers', () => {
  it('lists the layers off, where they cover the map', () => {
    registerMapLayer('maps', CADASTRE)
    const view = makeView()
    const [overlay] = pluginOverlays(view)
    expect(overlay).toMatchObject({
      handle: HANDLE,
      desc: 'Cadastre',
      visible: false,
      group: 'external',
      opacity: 1,
      status: '',
    })
    view._bounds = bounds(0, 50, 5, 52)
    expect(pluginOverlays(view)).toEqual([])
  })

  it('shows the title in the language of the user', () => {
    registerMapLayer('maps', CADASTRE)
    setTranslations('maps', {de: {Cadastre: 'Kataster'}})
    const view = makeView()
    view.appState.i18n.lang = 'de'
    expect(pluginOverlays(view)[0].desc).toBe('Kataster')
  })

  it('takes layers registered after the view was created', () => {
    const view = makeView()
    view.connectedCallback()
    expect(pluginOverlays(view)).toEqual([])
    registerMapLayer('maps', CADASTRE)
    expect(pluginOverlays(view).map(overlay => overlay.handle)).toEqual([
      HANDLE,
    ])
    unregisterPlugin('maps')
    expect(pluginOverlays(view)).toEqual([])
    view.disconnectedCallback()
  })

  it('saves a layer switched on and restores it', () => {
    registerMapLayer('maps', CADASTRE)
    const view = makeView()
    view._handleOverlayToggle({
      detail: {overlay: {handle: HANDLE}, visible: true},
    })
    expect(pluginOverlays(view)[0].visible).toBe(true)
    expect(getMapLayerSettings().shownMapLayers).toEqual([HANDLE])
    // the tree's own overlays are not hidden by it
    expect(view._hiddenOverlaysHandles).not.toContain(HANDLE)

    const restored = makeView()
    expect(pluginOverlays(restored)[0].visible).toBe(true)

    restored._handleOverlayToggle({
      detail: {overlay: {handle: HANDLE}, visible: false},
    })
    expect(getMapLayerSettings().shownMapLayers).toEqual([])
  })

  it('says when tiles fail to load or the map is zoomed out too far', () => {
    registerMapLayer('maps', {...CADASTRE, minzoom: 15})
    const view = makeView()
    expect(pluginOverlays(view)[0].status).toBe('Zoom in to see this map')
    view._handleMapLayerStatus({detail: {handle: HANDLE, failed: true}})
    expect(pluginOverlays(view)[0].status).toBe('Could not load this map')
    view._handleMapLayerStatus({detail: {handle: HANDLE, failed: false}})
    view._zoom = 15
    expect(pluginOverlays(view)[0].status).toBe('')
  })
})
