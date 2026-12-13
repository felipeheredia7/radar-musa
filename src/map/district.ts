import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import type { GeoJSONSource, Map as MlMap, PaddingOptions } from 'maplibre-gl'
import { color } from '../theme/tokens'
import { geometryBBox } from './geo'

// Contorno do bairro escolhido (seção 1: "O contorno do bairro aparece").

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

export function addDistrictLayers(map: MlMap) {
  map.addSource('district', { type: 'geojson', data: EMPTY })
  map.addLayer({
    id: 'district-fill',
    type: 'fill',
    source: 'district',
    paint: { 'fill-color': color.wine, 'fill-opacity': 0, 'fill-opacity-transition': { duration: 600, delay: 0 } },
  })
  map.addLayer({
    id: 'district-glow',
    type: 'line',
    source: 'district',
    paint: { 'line-color': color.gold, 'line-width': 8, 'line-blur': 8, 'line-opacity': 0, 'line-opacity-transition': { duration: 600, delay: 0 } },
  })
  map.addLayer({
    id: 'district-line',
    type: 'line',
    source: 'district',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': color.champagne, 'line-width': 2, 'line-opacity': 0, 'line-opacity-transition': { duration: 600, delay: 0 } },
  })
}

export function setDistrict(map: MlMap, f: Feature<Polygon | MultiPolygon> | null) {
  ;(map.getSource('district') as GeoJSONSource | undefined)?.setData(f ?? EMPTY)
  map.setPaintProperty('district-fill', 'fill-opacity', f ? 0.2 : 0)
  map.setPaintProperty('district-glow', 'line-opacity', f ? 0.45 : 0)
  map.setPaintProperty('district-line', 'line-opacity', f ? 1 : 0)
  // O contorno da cidade recua quando o bairro aparece.
  if (map.getLayer('outline-fill')) map.setPaintProperty('outline-fill', 'fill-opacity', f ? 0 : 0.14)
  if (map.getLayer('outline-glow')) map.setPaintProperty('outline-glow', 'line-opacity', f ? 0.12 : 0.35)
}

/** Enquadra o bairro dentro da área útil (descontando gaveta e rodapé). */
export function flyToDistrict(map: MlMap, f: Feature<Polygon | MultiPolygon>, padding: PaddingOptions, reduced: boolean) {
  const [w, s, e, n] = geometryBBox(f.geometry)
  map.fitBounds(
    [
      [w, s],
      [e, n],
    ],
    { padding, duration: reduced ? 0 : 1600, maxZoom: 16.2, essential: true },
  )
}
