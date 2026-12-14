import { useEffect, useState } from 'react'
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import municipalitiesJson from '../data/territory/municipalities.json'
import outlinesJson from '../data/territory/outlines.json'
import type { AreaFeature, Municipality, TerritoryProvider } from './types'

// Provedor territorial com cache local de dados reais do IBGE e do OpenStreetMap.
// Gerado por scripts/fetch-territory.mjs. Funciona offline.

const muni = municipalitiesJson as { rows: Municipality[]; fetchedAt: string; populationYear: number }
const outlines = outlinesJson as unknown as { features: AreaFeature[] }

// Bairros reais (Overture Divisions, origem OpenStreetMap) de todos os municípios que os têm
// (scripts/overture_brasil.py → public/bairros/{ibge}.json), baixados quando a cidade abre.
type Districts = FeatureCollection<Polygon | MultiPolygon>
/** Cidade sem polígonos de bairro: a cidade inteira vira uma área só. */
export const WHOLE_CITY = 'Toda a cidade'
/** Nome da área para frases: "em Moinhos de Vento", ou o nome da cidade quando é a cidade inteira. */
export const areaName = (district: string, cityName: string) => (district === WHOLE_CITY ? cityName : district)
const districtsByMunicipality = new Map<string, Districts>()
const districtJobs = new Map<string, Promise<Districts | undefined>>()

export function loadDistricts(code: string): Promise<Districts | undefined> {
  const have = districtsByMunicipality.get(code)
  if (have) return Promise.resolve(have)
  let job = districtJobs.get(code)
  if (!job) {
    job = fetch(`${import.meta.env.BASE_URL}bairros/${code}.json`, { signal: AbortSignal.timeout(10000) })
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? (r.json() as Promise<Districts>) : undefined))
      .then(async (d) => {
        if (!d) {
          const outline = await territoryCache.getOutline(code)
          if (outline) d = { type: 'FeatureCollection', features: [{ ...outline, properties: { ...outline.properties, name: WHOLE_CITY } }] }
        }
        if (d) districtsByMunicipality.set(code, d)
        return d
      })
      .catch(() => {
        districtJobs.delete(code) // falha de rede: tenta de novo na próxima vez
        return undefined
      })
    districtJobs.set(code, job)
  }
  return job
}

/** Bairros da cidade, re-renderizando quando o arquivo chega. */
export function useDistricts(code: string | null | undefined): Districts | undefined {
  const [, bump] = useState(0)
  const have = code ? districtsByMunicipality.get(code) : undefined
  useEffect(() => {
    if (!code || districtsByMunicipality.has(code)) return
    let alive = true
    void loadDistricts(code).then(() => alive && bump((n) => n + 1))
    return () => {
      alive = false
    }
  }, [code])
  return have
}

/** Normaliza para busca: sem acento, minúsculas, sem pontuação. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const index = muni.rows.map((m) => ({ m, key: normalize(`${m.name} ${m.uf}`), name: normalize(m.name) }))
const byCode = new Map(muni.rows.map((m) => [m.code, m]))
const liveOutlines = new Map<string, AreaFeature>()

export const territoryCache: TerritoryProvider = {
  searchMunicipalities(query, limit = 8) {
    const q = normalize(query)
    if (!q) return []
    // Prioridade: começa com o termo > contém o termo; desempate por população (resolve homônimos).
    const starts: Municipality[] = []
    const contains: Municipality[] = []
    for (const row of index) {
      if (row.name.startsWith(q) || row.key.startsWith(q)) starts.push(row.m)
      else if (row.key.includes(q)) contains.push(row.m)
    }
    const byPop = (a: Municipality, b: Municipality) => (b.population ?? 0) - (a.population ?? 0)
    return [...starts.sort(byPop), ...contains.sort(byPop)].slice(0, limit)
  },
  getMunicipality: (code) => byCode.get(code),
  async getOutline(code, signal) {
    const cached = outlines.features.find((f) => f.properties?.code === code) ?? liveOutlines.get(code)
    if (cached) return cached
    try {
      const res = await fetch(
        `https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${code}?formato=application/vnd.geo+json&qualidade=intermediaria`,
        { signal: signal ?? AbortSignal.timeout(10000) },
      )
      if (!res.ok) return undefined
      const gj = (await res.json()) as FeatureCollection<Polygon | MultiPolygon>
      const f = gj.features[0]
      if (!f) return undefined
      const feature: AreaFeature = { ...f, properties: { code, source: 'IBGE Malhas v3' } }
      liveOutlines.set(code, feature)
      return feature
    } catch {
      return undefined // sem rede: a tela oferece a lista e o mapa do estado
    }
  },
  getDistricts: (code) => districtsByMunicipality.get(code),
  stamp: () => ({
    source: `IBGE (população ${muni.populationYear}) · OpenStreetMap`,
    fetchedAt: muni.fetchedAt,
    isDemo: false,
  }),
}
