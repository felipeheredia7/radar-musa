import { useEffect, useState } from 'react'
import { WHOLE_CITY, normalize } from './territory'
import type { Business, BusinessSegment, PlacesProvider } from './types'

// Negócios reais do Overture Places para todos os municípios do Brasil
// (scripts/overture_brasil.py → public/locais/{ibge}.json). Cidade sem arquivo: nenhum local cadastrado.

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
      const name = area.kind === 'district' ? area.districtName : ''
      const want = normalize(name)
      // "Toda a cidade": cidade sem bairros, todos os locais dela.
      const inArea = name === WHOLE_CITY ? (r: Row) => !r[5] : (r: Row) => !!r[5] && normalize(r[5]) === want
      return doc.places
        .filter((r) => inArea(r) && (!segments.length || segments.includes(r[2])))
        .map(toBusiness)
    },
    stamp: () => stamp,
  }
}

/** Locais da área, sempre da base real. */
export const placesProvider = overturePlaces

/** Base da cidade (para contar parceiros por bairro e sugerir onde divulgar). */
export function useCityPlaces(code: string | null): CityPlaces | null {
  const [doc, setDoc] = useState<{ code: string; doc: CityPlaces | null } | null>(null)
  useEffect(() => {
    if (!code) return
    let alive = true
    void loadCityPlaces(code).then((d) => alive && setDoc({ code, doc: d }))
    return () => {
      alive = false
    }
  }, [code])
  return doc && doc.code === code ? doc.doc : null
}

/** Parceiros compatíveis com os segmentos, por bairro. */
export function countByDistrict(doc: CityPlaces | null, segments: BusinessSegment[]): Map<string, number> {
  const m = new Map<string, number>()
  if (!doc) return m
  for (const r of doc.places) {
    if (!segments.includes(r[2])) continue
    const k = r[5] ?? WHOLE_CITY
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return m
}

