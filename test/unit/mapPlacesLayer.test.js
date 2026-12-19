import {describe, expect, it} from 'vitest'

import '../../src/components/GrampsjsMapPlacesLayer.js'
import {PLACES_HEATMAP, PLACES_POINTS} from '../../src/mapHeatmap.js'

const places = [
  {handle: 'a', name: 'Alpha', lat: 50, long: 8, weight: 1},
  {handle: 'b', name: 'Beta', lat: 51, long: 9, weight: 10},
]

function layer(mode) {
  const el = document.createElement('grampsjs-map-places-layer')
  el.places = places
  el.mode = mode
  return el
}

describe('GrampsjsMapPlacesLayer', () => {
  it('leaves out the heat of the places when showing points', () => {
    const {features} = layer(PLACES_POINTS)._buildGeoJSON()
    expect(features.map(f => f.properties.heat)).toEqual([undefined, undefined])
  })

  it('weighs the places by their events in the heat map', () => {
    const {features} = layer(PLACES_HEATMAP)._buildGeoJSON()
    expect(features.map(f => f.properties.heat)).toEqual([0.25, 1])
  })
})
