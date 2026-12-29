import {describe, it, expect, vi, afterEach} from 'vitest'

import {loadProtocolTile, registerTileSource} from '../../src/mapTiles.js'

const tileUrl = (template, z, x, y) =>
  template.replace('{z}', z).replace('{x}', x).replace('{y}', y)

describe('the tile protocol', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const bytes = async data => [...new Uint8Array(data)]

  it('hands out a URL template for a layer', () => {
    expect(registerTileSource('a/b', async () => null)).to.equal(
      'grampsjs-tiles://a%2Fb/{z}/{x}/{y}'
    )
  })

  it("gets a tile from the layer's loadTile", async () => {
    const loadTile = vi.fn(async () => new Uint8Array([1, 2, 3]).buffer)
    const template = registerTileSource('loader', loadTile)
    const controller = new AbortController()
    const {data} = await loadProtocolTile(
      {url: tileUrl(template, 3, 4, 5)},
      controller
    )
    expect(loadTile).toHaveBeenCalledWith({
      z: 3,
      x: 4,
      y: 5,
      signal: controller.signal,
    })
    expect(await bytes(data)).to.deep.equal([1, 2, 3])
  })

  it('takes a Blob', async () => {
    const template = registerTileSource(
      'blob',
      async () => new Blob([new Uint8Array([7, 8])])
    )
    const {data} = await loadProtocolTile(
      {url: tileUrl(template, 1, 0, 1)},
      new AbortController()
    )
    expect(await bytes(data)).to.deep.equal([7, 8])
  })

  it('hands out a transparent tile for a tile left empty', async () => {
    // Like browsers, refuse to export a canvas without a context
    class FakeCanvas {
      getContext() {
        this.context = {}
        return this.context
      }

      async convertToBlob() {
        if (!this.context) throw new Error('no rendering context')
        return new Blob([new Uint8Array([137, 80])])
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeCanvas)
    const template = registerTileSource('empty', async () => null)
    const {data} = await loadProtocolTile(
      {url: tileUrl(template, 2, 1, 1)},
      new AbortController()
    )
    expect(await bytes(data)).to.deep.equal([137, 80])
  })

  it('fails for a failing loadTile and an unknown layer', async () => {
    const template = registerTileSource('failing', async () => {
      throw new Error('503')
    })
    await expect(
      loadProtocolTile({url: tileUrl(template, 1, 0, 1)}, new AbortController())
    ).rejects.toThrow(/503/)
    await expect(
      loadProtocolTile(
        {url: 'grampsjs-tiles://nope/1/0/0'},
        new AbortController()
      )
    ).rejects.toThrow(/Unknown tile/)
  })
})
