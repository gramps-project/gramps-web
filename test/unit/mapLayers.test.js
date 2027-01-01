import {describe, it, expect} from 'vitest'

import {
  escapeHtml,
  expandViewport,
  isLayerOutside,
  isTileUrl,
  parseMapLayer,
} from '../../src/mapLayers.js'

const XYZ = 'https://tiles.example.org/{z}/{x}/{y}.png'
const WMS =
  'https://maps.example.org/export?bbox={bbox-epsg-3857}&size=256,256&f=image'

describe('isTileUrl', () => {
  it('accepts xyz, quadkey and bbox templates', () => {
    expect(isTileUrl(XYZ)).to.equal(true)
    expect(isTileUrl(WMS)).to.equal(true)
    expect(isTileUrl('https://t.example.org/{quadkey}.jpg')).to.equal(true)
    expect(isTileUrl('http://localhost:8080/{z}/{x}/{y}.png')).to.equal(true)
  })

  it('rejects URLs without tile placeholders or with other protocols', () => {
    expect(isTileUrl('https://tiles.example.org/map.png')).to.equal(false)
    expect(isTileUrl('https://tiles.example.org/{z}/{x}.png')).to.equal(false)
    expect(isTileUrl('javascript:alert(1)//{z}/{x}/{y}')).to.equal(false)
    expect(isTileUrl('ftp://tiles.example.org/{z}/{x}/{y}')).to.equal(false)
    expect(isTileUrl('not a url {z}/{x}/{y}')).to.equal(false)
    expect(isTileUrl(undefined)).to.equal(false)
  })
})

describe('escapeHtml', () => {
  it('escapes markup', () => {
    expect(escapeHtml('<img src=x onerror="a()"> & \'b\'')).to.equal(
      '&lt;img src=x onerror=&quot;a()&quot;&gt; &amp; &#39;b&#39;'
    )
  })
})

describe('parseMapLayer', () => {
  it('reads a layer with a tile URL', () => {
    expect(
      parseMapLayer('maps', {
        name: 'cadastre',
        title: ' Cadastre ',
        url: WMS,
        attribution: 'State',
        bounds: [13, 46, 16, 48],
        minzoom: 12,
        maxzoom: 19,
      })
    ).to.deep.equal({
      id: 'maps/cadastre',
      handle: 'plugin-map:maps/cadastre',
      key: 'maps',
      name: 'cadastre',
      title: 'Cadastre',
      url: WMS,
      attribution: 'State',
      bounds: [13, 46, 16, 48],
      minzoom: 12,
      maxzoom: 19,
    })
  })

  it('takes a loadTile function instead of a URL', () => {
    const loadTile = async () => null
    const layer = parseMapLayer('maps', {name: 'a', title: 'A', loadTile})
    expect(layer.loadTile).to.equal(loadTile)
    expect(layer).not.to.have.property('url')
    expect(layer).not.to.have.property('bounds')
    expect(layer.attribution).to.equal('')
  })

  it('escapes attributions', () => {
    const layer = parseMapLayer('maps', {
      name: 'a',
      title: 'A',
      url: XYZ,
      attribution: '<b>State</b>',
    })
    expect(layer.attribution).to.equal('&lt;b&gt;State&lt;/b&gt;')
  })

  it('throws for a layer the map view can not show', () => {
    const valid = {name: 'a', title: 'A', url: XYZ}
    ;[
      [{...valid, name: 'Has Spaces'}, /Invalid map layer name/],
      [{...valid, name: undefined}, /Invalid map layer name/],
      [{...valid, title: ' '}, /no title/],
      [{...valid, url: 'https://tiles.example.org/map.png'}, /tile URL/],
      [{...valid, url: undefined, loadTile: 'x'}, /not a function/],
      [{...valid, attribution: 5}, /not text/],
      [{...valid, bounds: [16, 46, 13, 48]}, /bounds/],
      [{...valid, bounds: [13, 46, 16]}, /bounds/],
      [{...valid, minzoom: -1}, /zoom range/],
      [{...valid, minzoom: 12, maxzoom: 10}, /zoom range/],
    ].forEach(([layer, error]) => {
      expect(() => parseMapLayer('maps', layer)).toThrow(error)
    })
    expect(() => parseMapLayer('maps', undefined)).toThrow(/name/)
  })
})

describe('expandViewport', () => {
  it('grows the viewport by its size on each side', () => {
    expect(
      expandViewport({west: 10, south: 40, east: 12, north: 41})
    ).to.deep.equal({west: 8, south: 39, east: 14, north: 42})
    expect(expandViewport(null)).to.equal(null)
  })
})

describe('isLayerOutside', () => {
  const layer = parseMapLayer('maps', {
    name: 'a',
    title: 'A',
    url: XYZ,
    bounds: [13, 46, 16, 48],
  })

  it('tells whether the layer overlaps the viewport, grown or not', () => {
    const linz = {west: 14.2, south: 48.25, east: 14.35, north: 48.35}
    expect(isLayerOutside(layer, linz)).to.equal(true)
    expect(isLayerOutside(layer, expandViewport(linz, 2))).to.equal(true)
    const graz = {west: 15.4, south: 47.0, east: 15.5, north: 47.1}
    expect(isLayerOutside(layer, graz)).to.equal(false)
    // a view just east of the layer is near it once grown
    const east = {west: 16.1, south: 47.0, east: 16.3, north: 47.1}
    expect(isLayerOutside(layer, east)).to.equal(true)
    expect(isLayerOutside(layer, expandViewport(east))).to.equal(false)
  })

  it('is never outside without a viewport or bounds', () => {
    expect(isLayerOutside(layer, null)).to.equal(false)
    const unbounded = parseMapLayer('maps', {name: 'b', title: 'B', url: XYZ})
    expect(
      isLayerOutside(unbounded, {west: 0, south: 0, east: 1, north: 1})
    ).to.equal(false)
  })
})
