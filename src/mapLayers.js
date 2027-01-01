/*
Map layers of plugins: raster maps from tile services, such as historical
maps, that the map view shows under "External" in the layer switcher, off
until the user switches them on.

A plugin registers each layer with host.registerMapLayer({
  name,         // unique within the plugin
  title,        // shown in the layer switcher
  url,          // tile URL template, see isTileUrl, or instead
  loadTile,     // a function returning the image of a tile, see mapTiles.js
  attribution,  // optional plain text, shown while the layer is on
  bounds,       // optional [west, south, east, north] in degrees
  minzoom,      // optional
  maxzoom,      // optional
})
*/

// Prefix of the layer handles, which keeps them apart from media handles
export const MAP_LAYER_PREFIX = 'plugin-map:'

const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/

const TILE_PLACEHOLDERS = /\{(z|x|y|quadkey|bbox-epsg-3857)\}/g

const isText = value => typeof value === 'string' && value.trim() !== ''

const isZoom = value => Number.isFinite(value) && value >= 0 && value <= 24

// Whether `url` is an http(s) URL template with {z}/{x}/{y}, {quadkey} or,
// for WMS and ArcGIS services, {bbox-epsg-3857}
export function isTileUrl(url) {
  if (!isText(url)) return false
  const placeholders = url.match(TILE_PLACEHOLDERS) ?? []
  const hasTile =
    ['{z}', '{x}', '{y}'].every(p => placeholders.includes(p)) ||
    placeholders.includes('{quadkey}') ||
    placeholders.includes('{bbox-epsg-3857}')
  if (!hasTile) return false
  try {
    const {protocol} = new URL(url.replace(TILE_PLACEHOLDERS, '0'))
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

// MapLibre shows attributions as HTML, and a plugin may take them from its
// configuration, so they are escaped.
export function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function isBounds(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4) return false
  if (!bounds.every(Number.isFinite)) return false
  const [west, south, east, north] = bounds
  return west < east && south < north
}

// The layer of the plugin `key` as the map view uses it, with its handle.
// Throws if it lacks what the map view needs from it.
export function parseMapLayer(key, layer) {
  const {name, title, url, loadTile, attribution = '', bounds} = layer ?? {}
  const {minzoom, maxzoom} = layer ?? {}
  if (!NAME_PATTERN.test(name ?? '')) {
    throw new Error(`Invalid map layer name: ${name}`)
  }
  if (!isText(title)) {
    throw new Error(`The map layer "${name}" has no title`)
  }
  if (loadTile !== undefined && typeof loadTile !== 'function') {
    throw new Error(`The loadTile of the map layer "${name}" is not a function`)
  }
  if (!loadTile && !isTileUrl(url)) {
    throw new Error(`The map layer "${name}" has no valid tile URL`)
  }
  if (typeof attribution !== 'string') {
    throw new Error(`The attribution of the map layer "${name}" is not text`)
  }
  if (bounds !== undefined && !isBounds(bounds)) {
    throw new Error(
      `The bounds of the map layer "${name}" are not [west, south, east, north]`
    )
  }
  if (
    [minzoom, maxzoom].some(zoom => zoom !== undefined && !isZoom(zoom)) ||
    (minzoom !== undefined && maxzoom !== undefined && minzoom > maxzoom)
  ) {
    throw new Error(`The zoom range of the map layer "${name}" is invalid`)
  }
  return {
    id: `${key}/${name}`,
    handle: `${MAP_LAYER_PREFIX}${key}/${name}`,
    key,
    name,
    title: title.trim(),
    ...(loadTile ? {loadTile} : {url}),
    attribution: escapeHtml(attribution.trim()),
    ...(bounds ? {bounds: [...bounds]} : {}),
    ...(minzoom !== undefined ? {minzoom} : {}),
    ...(maxzoom !== undefined ? {maxzoom} : {}),
  }
}

// The viewport {west, south, east, north} grown by `margin` times its size
// on each side
export function expandViewport(viewport, margin = 1) {
  if (!viewport) return viewport
  const width = (viewport.east - viewport.west) * margin
  const height = (viewport.north - viewport.south) * margin
  return {
    west: viewport.west - width,
    south: viewport.south - height,
    east: viewport.east + width,
    north: viewport.north + height,
  }
}

// Whether a layer has nothing to show in the viewport
// {west, south, east, north}
export function isLayerOutside(layer, viewport) {
  if (!viewport || !layer.bounds) return false
  const [west, south, east, north] = layer.bounds
  return (
    east < viewport.west ||
    west > viewport.east ||
    north < viewport.south ||
    south > viewport.north
  )
}
