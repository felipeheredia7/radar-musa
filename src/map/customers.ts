import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MlMap, PaddingOptions } from 'maplibre-gl'
import { color } from '../theme/tokens'
import { geometryBBox } from './geo'

// Camada "Minhas clientes" (seção 4): compradoras em vinho com contorno champanhe e rótulo
// numérico; interessadas com borda rosa pontilhada. Só agregados por bairro, nunca pontos.

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

export interface CustomerArea {
  feature: Feature<Polygon | MultiPolygon>
  district: string
  /** null = abaixo do limiar, suprimido. */
  buyers: number | null
  interested: number | null
}

export function addCustomerLayers(map: MlMap) {
  if (map.getSource('customers')) return
  map.addSource('customers', { type: 'geojson', data: EMPTY })
  map.addLayer({
    id: 'customers-buyers',
    type: 'fill',
    source: 'customers',
    filter: ['==', ['get', 'mode'], 'buyers'],
    paint: {
      'fill-color': color.wine,
      'fill-opacity': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.28, 1, 0.62],
    },
  })
  map.addLayer({
    id: 'customers-buyers-line',
    type: 'line',
    source: 'customers',
    filter: ['==', ['get', 'mode'], 'buyers'],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': color.champagne, 'line-width': 2 },
  })
  map.addLayer({
    id: 'customers-interested',
    type: 'line',
    source: 'customers',
    filter: ['==', ['get', 'mode'], 'interested'],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': color.rose, 'line-width': 2.5, 'line-dasharray': [0.6, 2] },
  })
}

let labels: maplibregl.Marker[] = []

function center(f: Feature<Polygon | MultiPolygon>): [number, number] {
  const [w, s, e, n] = geometryBBox(f.geometry)
  return [(w + e) / 2, (s + n) / 2]
}

/** Atualiza a camada. Áreas sem nenhum valor visível ficam de fora do mapa. */
export function setCustomerAreas(map: MlMap, areas: CustomerArea[] | null) {
  labels.forEach((m) => m.remove())
  labels = []
  const src = map.getSource('customers') as GeoJSONSource | undefined
  if (!src) return
  if (!areas) {
    src.setData(EMPTY)
    return
  }
  const max = Math.max(1, ...areas.map((a) => a.buyers ?? 0))
  const features = areas
    .filter((a) => a.buyers != null || a.interested != null)
    .map((a) => ({
      ...a.feature,
      properties: { district: a.district, mode: a.buyers != null ? 'buyers' : 'interested', weight: (a.buyers ?? 0) / max },
    }))
  src.setData({ type: 'FeatureCollection', features })

  for (const a of areas) {
    if (a.buyers == null && a.interested == null) continue
    const el = document.createElement('div')
    el.className = `cust-label ${a.buyers != null ? 'is-buyers' : 'is-interested'}`
    const n = a.buyers ?? a.interested!
    const unit = a.buyers != null ? (n === 1 ? 'compradora' : 'compradoras') : n === 1 ? 'interessada' : 'interessadas'
    el.innerHTML = `<strong>${n}</strong><span>${unit}</span><em>${a.district}</em>`
    labels.push(new maplibregl.Marker({ element: el }).setLngLat(center(a.feature)).addTo(map))
  }
}

/** Enquadra os bairros com dados de clientes. */
export function fitCustomerAreas(map: MlMap, areas: CustomerArea[], padding: PaddingOptions, reduced: boolean) {
  if (!areas.length) return
  const boxes = areas.map((a) => geometryBBox(a.feature.geometry))
  const w = Math.min(...boxes.map((b) => b[0]))
  const s = Math.min(...boxes.map((b) => b[1]))
  const e = Math.max(...boxes.map((b) => b[2]))
  const n = Math.max(...boxes.map((b) => b[3]))
  map.fitBounds(
    [
      [w, s],
      [e, n],
    ],
    { padding, duration: reduced ? 0 : 1400, maxZoom: 15.2, essential: true },
  )
}
