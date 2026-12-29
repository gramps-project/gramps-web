import {LitElement} from 'lit'
import {registerTileSource} from '../mapTiles.js'
import {fireEvent} from '../util.js'

// Ids of the layers that the map view adds for the tree's own data. An
// external map stays below all of them.
const DATA_LAYER_PREFIXES = [
  'tile-overlay-',
  'overlay-',
  'vector-',
  'wikidata-buildings-layer',
  'person-lines-',
  'places-',
]

// A raster map from a tile URL template ({z}/{x}/{y}, {quadkey}, or
// {bbox-epsg-3857} for WMS and ArcGIS services), such as a historical map of
// a plugin, or from a plugin's loadTile({z, x, y, signal}) function. MapLibre
// shows its attribution while the layer is visible.
//
// Fires map:layer-status with {handle, failed} when its tiles start or stop
// failing to load: failed while tiles have failed and none has loaded.
class GrampsjsMapRasterLayer extends LitElement {
  static get properties() {
    return {
      // The MapLibre layer and source id
      handle: {type: String},
      url: {type: String},
      // Returns the image of a tile instead of url, see mapTiles.js
      loadTile: {attribute: false},
      // HTML, escaped by the caller
      attribution: {type: String},
      // [west, south, east, north]
      bounds: {
        type: Array,
        hasChanged: (newVal, oldVal) =>
          JSON.stringify(newVal) !== JSON.stringify(oldVal),
      },
      minzoom: {type: Number},
      maxzoom: {type: Number},
      opacity: {type: Number},
      hidden: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.handle = ''
    this.url = ''
    this.loadTile = undefined
    this.attribution = ''
    this.bounds = null
    this.minzoom = undefined
    this.maxzoom = undefined
    this.opacity = 1
    this.hidden = false
    this._map = null
    this._resetTileCounts()
    this._onSourceData = e => {
      if (e.sourceId !== this.handle || !e.tile) return
      if (e.tile.state === 'loaded') this._tilesLoaded += 1
      // A tile that doesn't exist (404) comes as data, not as an error
      else if (e.tile.state === 'errored') this._tilesFailed += 1
      this._fireStatus()
    }
  }

  // No shadow DOM — renders no UI.
  createRenderRoot() {
    return this
  }

  get _failed() {
    return this._tilesFailed > 0 && this._tilesLoaded === 0
  }

  _resetTileCounts() {
    this._tilesLoaded = 0
    this._tilesFailed = 0
    this._firedFailed = false
  }

  _fireStatus() {
    const failed = this._failed
    if (failed === this._firedFailed) return
    this._firedFailed = failed
    fireEvent(this, 'map:layer-status', {handle: this.handle, failed})
  }

  // Called by GrampsjsMap for a MapLibre error event with a sourceId.
  // Returns whether the error belongs to this layer.
  handleSourceError(e) {
    if (e.sourceId !== this.handle) return false
    this._tilesFailed += 1
    this._fireStatus()
    return true
  }

  get _hasTiles() {
    return Boolean(this.handle && (this.url || this.loadTile))
  }

  get _tiles() {
    if (!this.loadTile) return [this.url]
    return [registerTileSource(this.handle, this.loadTile)]
  }

  get _sourceSpec() {
    return {
      type: 'raster',
      tiles: this._tiles,
      tileSize: 256,
      ...(this.attribution ? {attribution: this.attribution} : {}),
      // Stops MapLibre requesting tiles outside the map.
      ...(this.bounds ? {bounds: this.bounds} : {}),
      ...(this.maxzoom !== undefined ? {maxzoom: this.maxzoom} : {}),
    }
  }

  get _layerSpec() {
    return {
      id: this.handle,
      type: 'raster',
      source: this.handle,
      ...(this.minzoom !== undefined ? {minzoom: this.minzoom} : {}),
      layout: {visibility: this.hidden ? 'none' : 'visible'},
      paint: {'raster-opacity': this.opacity},
    }
  }

  // Called by GrampsjsMap after initial map load.
  addToMap(map) {
    this._map = map
    map.off('sourcedata', this._onSourceData)
    map.on('sourcedata', this._onSourceData)
    if (!this._hasTiles) return
    const layerId = this.handle
    if (!map.getSource(layerId)) map.addSource(layerId, this._sourceSpec)
    if (!map.getLayer(layerId)) {
      map.addLayer(this._layerSpec, this._beforeId(map))
    }
  }

  // eslint-disable-next-line class-methods-use-this
  _beforeId(map) {
    return map
      .getLayersOrder()
      .find(id => DATA_LAYER_PREFIXES.some(prefix => id.startsWith(prefix)))
  }

  _removeFromMap(layerId = this.handle) {
    if (!this._map || !layerId) return
    if (this._map.getLayer(layerId)) this._map.removeLayer(layerId)
    if (this._map.getSource(layerId)) this._map.removeSource(layerId)
  }

  // Called by GrampsjsMap inside setStyle's transformStyle callback so the
  // layer is part of the new style from its first frame. The map view renders
  // external maps before its data layers, which keeps them below.
  getTransformStyleContribution(_prev, next) {
    if (!this._hasTiles) return next
    return {
      ...next,
      sources: {...next.sources, [this.handle]: this._sourceSpec},
      layers: [...next.layers, this._layerSpec],
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this._map?.off('sourcedata', this._onSourceData)
    this._removeFromMap()
  }

  updated(changed) {
    if (!this._map) return
    const sourceProps = [
      'url',
      'loadTile',
      'attribution',
      'bounds',
      'minzoom',
      'maxzoom',
    ]
    if (changed.has('handle')) {
      this._removeFromMap(changed.get('handle'))
      this._resetTileCounts()
      this.addToMap(this._map)
      return
    }
    if (sourceProps.some(prop => changed.has(prop))) {
      // A raster source can't be changed in place, so drop and re-add.
      this._removeFromMap()
      this._resetTileCounts()
      fireEvent(this, 'map:layer-status', {handle: this.handle, failed: false})
      this.addToMap(this._map)
      return
    }
    if (!this._map.getLayer(this.handle)) return
    if (changed.has('opacity')) {
      this._map.setPaintProperty(this.handle, 'raster-opacity', this.opacity)
    }
    if (changed.has('hidden')) {
      this._map.setLayoutProperty(
        this.handle,
        'visibility',
        this.hidden ? 'none' : 'visible'
      )
    }
  }
}

window.customElements.define(
  'grampsjs-map-raster-layer',
  GrampsjsMapRasterLayer
)
