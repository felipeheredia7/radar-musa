import { useEffect, useState } from 'react'
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import municipalitiesJson from '../data/territory/municipalities.json'
import outlinesJson from '../data/territory/outlines.json'
import type { AreaFeature, Municipality, TerritoryProvider } from './types'

// Provedor territorial com cache local de dados reais do IBGE e do OpenStreetMap.
// Gerado por scripts/fetch-territory.mjs. Funciona offline.

const muni = municipalitiesJson as { rows: Municipality[]; fetchedAt: string; populationYear: number }
const outlines = outlinesJson as unknown as { features: AreaFeature[] }

// Bairros do OpenStreetMap (scripts/osm_bairros.py), um arquivo por cidade, carregado quando a cidade abre
// (fora do carregamento inicial). Em Porto Alegre, Moinhos de Vento e Rio Branco vêm do arquivo original
// da cena, sem alteração, para a gravação manter o enquadramento.
type Districts = FeatureCollection<Polygon | MultiPolygon>
const districtFiles = import.meta.glob<{ default: unknown }>('../data/territory/districts-*.json')
const districtsByMunicipality = new Map<string, Districts>()
const districtJobs = new Map<string, Promise<Districts | undefined>>()

export function loadDistricts(code: string): Promise<Districts | undefined> {
  const have = districtsByMunicipality.get(code)
  if (have) return Promise.resolve(have)
  let job = districtJobs.get(code)
  if (!job) {
    const file = districtFiles[`../data/territory/districts-${code}.json`]
    job = file
      ? file().then((m) => {
          const d = m.default as Districts
          districtsByMunicipality.set(code, d)
          return d
        })
      : Promise.resolve(undefined)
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
        { signal },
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
