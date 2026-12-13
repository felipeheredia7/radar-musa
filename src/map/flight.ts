import type { Feature, FeatureCollection, LineString, MultiPolygon, Polygon } from 'geojson'
import type { GeoJSONSource, Map as MlMap, PaddingOptions } from 'maplibre-gl'
import { color, motion } from '../theme/tokens'
import type { AreaFeature, BBox } from '../providers/types'
import { geometryBBox } from './geo'

// Câmera e contorno da chegada na cidade (seção 3, "Coreografia").

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }
const LINE_ON = 'rgba(255, 229, 174, 1)'
const LINE_OFF = 'rgba(255, 229, 174, 0)'

/** Camadas do contorno: preenchimento vinho e linha champanhe que se desenha com line-progress. */
export function addOutlineLayers(map: MlMap) {
  map.addSource('outline', { type: 'geojson', data: EMPTY })
  map.addSource('outline-line', { type: 'geojson', data: EMPTY, lineMetrics: true })
  map.addLayer({
    id: 'outline-fill',
    type: 'fill',
    source: 'outline',
    paint: { 'fill-color': color.wine, 'fill-opacity': 0, 'fill-opacity-transition': { duration: 700, delay: 0 } },
  })
  map.addLayer({
    id: 'outline-glow',
    type: 'line',
    source: 'outline-line',
    paint: { 'line-color': color.gold, 'line-width': 6, 'line-blur': 6, 'line-opacity': 0, 'line-opacity-transition': { duration: 700, delay: 0 } },
  })
  map.addLayer({
    id: 'outline-line',
    type: 'line',
    source: 'outline-line',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-width': 1.8, 'line-gradient': progressGradient(0) },
  })
}

function progressGradient(p: number) {
  const t = Math.min(1, Math.max(0.0001, p))
  if (t >= 1) return ['literal', LINE_ON] as unknown as never
  return ['step', ['line-progress'], LINE_ON, t, LINE_OFF] as unknown as never
}

function ringsAsLines(f: AreaFeature): Feature<LineString>[] {
  const polys: Polygon['coordinates'][] =
    f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : (f.geometry as MultiPolygon).coordinates
  return polys.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p[0] } }))
}

export function setOutline(map: MlMap, f: AreaFeature | null) {
  ;(map.getSource('outline') as GeoJSONSource).setData(f ?? EMPTY)
  ;(map.getSource('outline-line') as GeoJSONSource).setData(f ? { type: 'FeatureCollection', features: ringsAsLines(f) } : EMPTY)
  map.setPaintProperty('outline-line', 'line-gradient', progressGradient(0))
  map.setPaintProperty('outline-fill', 'fill-opacity', 0)
  map.setPaintProperty('outline-glow', 'line-opacity', 0)
}

/** Desenha o contorno como um traço que percorre a divisa e acende o preenchimento. */
export function revealOutline(map: MlMap, ms = 900): { done: Promise<void>; finish: () => void } {
  let raf = 0
  let resolve!: () => void
  const done = new Promise<void>((r) => (resolve = r))
  const finish = () => {
    cancelAnimationFrame(raf)
    map.setPaintProperty('outline-line', 'line-gradient', progressGradient(1))
    map.setPaintProperty('outline-fill', 'fill-opacity', 0.14)
    map.setPaintProperty('outline-glow', 'line-opacity', 0.35)
    resolve()
  }
  if (ms <= 0) {
    finish()
    return { done, finish }
  }
  const t0 = performance.now()
  const tick = (now: number) => {
    const p = Math.min(1, (now - t0) / ms)
    const eased = 1 - (1 - p) ** 3
    map.setPaintProperty('outline-line', 'line-gradient', progressGradient(eased))
    if (p < 1) raf = requestAnimationFrame(tick)
    else finish()
  }
  raf = requestAnimationFrame(tick)
  return { done, finish }
}

export interface CameraTarget {
  center: [number, number]
  zoom: number
  bbox: BBox
}

/** Enquadramento final da cidade com a margem pedida, sem mover a câmera. */
export function targetFor(map: MlMap, f: AreaFeature, padding: number | PaddingOptions): CameraTarget | null {
  const bbox = geometryBBox(f.geometry)
  // O MapLibre soma o padding atual da câmera (o deslocamento do globo) à margem pedida.
  // Zera só para o cálculo e devolve no mesmo frame: nada é desenhado no meio.
  const saved = map.getPadding()
  map.setPadding({ left: 0, right: 0, top: 0, bottom: 0 })
  const cam = map.cameraForBounds(
    [
      [bbox[0], bbox[1]],
      [bbox[2], bbox[3]],
    ],
    { padding },
  )
  map.setPadding(saved)
  if (!cam?.center || cam.zoom == null) return null
  const c = cam.center as { lng: number; lat: number }
  return { center: [c.lng, c.lat], zoom: Math.min(cam.zoom, 13), bbox }
}

/** Duração do voo proporcional à distância de zoom, dentro de 2,4–3,2 s. */
export function flightDuration(fromZoom: number, toZoom: number): number {
  const k = Math.min(1, Math.abs(toZoom - fromZoom) / 9)
  return Math.round(motion.flyMinMs + k * (motion.flyMaxMs - motion.flyMinMs))
}

/** Desaceleração longa no fim: a câmera chega devagar e revela o contorno. */
export const arrivalEasing = (t: number) => 1 - Math.pow(1 - t, 3.2)

/** Voo contínuo da esfera à cidade. Resolve no fim, ou quando interrompido. */
export function flyToTarget(map: MlMap, target: CameraTarget, opts: { duration: number }): Promise<void> {
  return new Promise((resolve) => {
    map.once('moveend', () => resolve())
    map.flyTo({
      center: target.center,
      zoom: target.zoom,
      bearing: 0,
      pitch: 0,
      padding: { left: 0, right: 0, top: 0, bottom: 0 },
      duration: opts.duration,
      curve: 1.5,
      easing: arrivalEasing,
      essential: true,
    })
  })
}
