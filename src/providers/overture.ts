import { useEffect, useState } from 'react'
import type { Scenario } from '../data/scenarios/types'
import { demoPlaces } from './demo'
import { normalize } from './territory'
import type { Business, BusinessSegment, PlacesProvider } from './types'

// Negócios reais do Overture Places, extraídos por cidade (scripts/overture_locais.py → public/locais/{ibge}.json).
// O bairro da cena gravada continua fictício; os demais bairros mostram locais reais.
// ?locais=demo volta à base só fictícia.

export const LIVE_PLACES = typeof location !== 'undefined' && new URLSearchParams(location.search).get('locais') !== 'demo'

type Row = [id: string, name: string, segment: BusinessSegment, lng: number, lat: number, district: string | null, channel: string | null]
export interface CityPlaces {
  municipalityCode: string
  source: string
  fetchedAt: string
  places: Row[]
}

const docs = new Map<string, Promise<CityPlaces | null>>()

export function loadCityPlaces(code: string): Promise<CityPlaces | null> {
  let job = docs.get(code)
  if (!job) {
    job = fetch(`${import.meta.env.BASE_URL}locais/${code}.json`)
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? (r.json() as Promise<CityPlaces>) : null))
      .catch(() => null)
    docs.set(code, job)
    // Falha de rede: deixa tentar de novo na próxima vez.
    void job.then((d) => d || docs.delete(code))
  }
  return job
}

const toBusiness = (r: Row): Business => ({
  id: `ovt:${r[0]}`,
  name: r[1],
  segment: r[2],
  position: [r[3], r[4]],
  districtName: r[5],
  commercialChannel: r[6],
  source: 'Overture Places',
  isDemo: false,
})

export function overturePlaces(): PlacesProvider {
  let stamp = { source: 'Overture Places', fetchedAt: new Date().toISOString(), isDemo: false }
  return {
    async findBusinesses(area, segments) {
      const code = area.kind === 'district' ? area.municipalityCode : null
      if (!code) return []
      const doc = await loadCityPlaces(code)
      if (!doc) return []
      stamp = { source: doc.source, fetchedAt: doc.fetchedAt, isDemo: false }
      const want = normalize(area.kind === 'district' ? area.districtName : '')
      return doc.places
        .filter((r) => r[5] && normalize(r[5]) === want && (!segments.length || segments.includes(r[2])))
        .map(toBusiness)
    },
    stamp: () => stamp,
  }
}

/** Bairro da cena: base fictícia da gravação. Outros bairros: Overture. */
export function isSceneDistrict(scenario: Scenario, code: string, district: string | null) {
  const s = scenario.scene
  return !!s && !!district && s.cityCode === code && normalize(s.district) === normalize(district)
}

export function scenePlaces(scenario: Scenario): PlacesProvider {
  const demo = demoPlaces(scenario)
  const real = overturePlaces()
  return {
    findBusinesses(area, segments, signal) {
      if (!LIVE_PLACES || (area.kind === 'district' && isSceneDistrict(scenario, area.municipalityCode, area.districtName))) {
        return demo.findBusinesses(area, segments, signal)
      }
      return real.findBusinesses(area, segments, signal)
    },
    stamp: () => real.stamp(),
  }
}

/** Base da cidade (para contar parceiros por bairro e sugerir onde divulgar). */
export function useCityPlaces(code: string | null): CityPlaces | null {
  const [doc, setDoc] = useState<{ code: string; doc: CityPlaces | null } | null>(null)
  useEffect(() => {
    if (!LIVE_PLACES || !code) return
    let alive = true
    void loadCityPlaces(code).then((d) => alive && setDoc({ code, doc: d }))
    return () => {
      alive = false
    }
  }, [code])
  return doc && doc.code === code ? doc.doc : null
}

/** Parceiros compatíveis com os segmentos, por bairro. */
export function countByDistrict(doc: CityPlaces | null, segments: BusinessSegment[], scenario?: Scenario): Map<string, number> {
  const m = new Map<string, number>()
  if (!doc) return m
  for (const r of doc.places) if (r[5] && segments.includes(r[2])) m.set(r[5], (m.get(r[5]) ?? 0) + 1)
  // O bairro da cena mostra a base fictícia: a contagem real não vale para ele.
  if (scenario?.scene && scenario.scene.cityCode === doc.municipalityCode) {
    for (const k of [...m.keys()]) if (normalize(k) === normalize(scenario.scene.district)) m.delete(k)
  }
  return m
}

