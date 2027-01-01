import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'

import {getMapLayerSettings} from '../../src/api.js'
import {
  registerMapLayer,
  registerPlugin,
  setTranslations,
  unregisterPlugin,
} from '../../src/plugins/registry.js'
import {GrampsjsViewMap} from '../../src/views/GrampsjsViewMap.js'
import '../../src/components/GrampsjsMapTileLayer.js'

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

  it('says when the map is zoomed out too far', () => {
    registerMapLayer('maps', {...CADASTRE, minzoom: 15})
    const view = makeView()
    expect(pluginOverlays(view)[0].status).toBe('Zoom in to see this map')
    view._zoom = 15
    expect(pluginOverlays(view)[0].status).toBe('')
  })
})

describe('the tile layer of a plugin map layer', () => {
  const style = props =>
    Object.assign(
      document.createElement('grampsjs-map-tile-layer'),
      {handle: HANDLE},
      props
    ).getTransformStyleContribution(null, {sources: {}, layers: []})

  it('takes its tiles, attribution, area and zoom range', () => {
    const {sources, layers} = style({
      url: XYZ,
      attribution: 'State',
      bounds: [
        [46, 13],
        [48, 16],
      ],
      minzoom: 12,
      maxzoom: 19,
      hidden: true,
      opacity: 0.5,
    })
    expect(sources[`tile-overlay-${HANDLE}`]).to.deep.equal({
      type: 'raster',
      tiles: [XYZ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'State',
      bounds: [13, 46, 16, 48],
    })
    expect(layers).to.deep.equal([
      {
        id: `tile-overlay-${HANDLE}`,
        type: 'raster',
        source: `tile-overlay-${HANDLE}`,
        minzoom: 12,
        layout: {visibility: 'none'},
        paint: {'raster-opacity': 0.5},
      },
    ])
  })

  it('loads its tiles with loadTile', () => {
    const {sources} = style({loadTile: async () => null})
    expect(sources[`tile-overlay-${HANDLE}`]).to.deep.equal({
      type: 'raster',
      tiles: ['grampsjs-tiles://plugin-map%3Amaps%2Fcadastre/{z}/{x}/{y}'],
      tileSize: 256,
      maxzoom: 18,
    })
  })
})
