// Raster tiles that a plugin draws itself with loadTile instead of giving a
// tile URL, such as a map reprojected from another coordinate system.
//
// Such a layer loads its tiles through the grampsjs-tiles protocol, which
// calls loadTile({z, x, y, signal}) and hands the image to MapLibre.

import {addProtocol} from 'maplibre-gl'

const PROTOCOL = 'grampsjs-tiles'

// The loadTile functions by layer id
const tileSources = new Map()
let protocolAdded = false
let emptyTile

// A transparent 1 × 1 PNG. A canvas without a context can't be exported.
async function getEmptyTile() {
  if (!emptyTile) {
    const canvas = new OffscreenCanvas(1, 1)
    canvas.getContext('2d')
    emptyTile = canvas
      .convertToBlob({type: 'image/png'})
      .then(blob => blob.arrayBuffer())
  }
  return (await emptyTile).slice(0)
}

// The protocol's handler: {data} with the image of the requested tile
export async function loadProtocolTile(params, abortController) {
  const match = new RegExp(`^${PROTOCOL}://([^/]+)/(\\d+)/(\\d+)/(\\d+)`).exec(
    params.url
  )
  const loadTile = match && tileSources.get(decodeURIComponent(match[1]))
  if (!loadTile) throw new Error(`Unknown tile ${params.url}`)
  const [z, x, y] = match.slice(2).map(Number)
  const data = await loadTile({z, x, y, signal: abortController.signal})
  if (data === null || data === undefined) return {data: await getEmptyTile()}
  return {data: data instanceof Blob ? await data.arrayBuffer() : data}
}

// Registers the loadTile({z, x, y, signal}) function of a layer and returns
// the tile URL template for its MapLibre source.
export function registerTileSource(layerId, loadTile) {
  if (!protocolAdded) {
    addProtocol(PROTOCOL, loadProtocolTile)
    protocolAdded = true
  }
  tileSources.set(layerId, loadTile)
  return `${PROTOCOL}://${encodeURIComponent(layerId)}/{z}/{x}/{y}`
}
