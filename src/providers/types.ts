// Contratos dos provedores de dados do Radar Musa.
// A interface só conversa com estes contratos. Trocar demo por dados reais
// (IBGE, Google Ads, OpenStreetMap, Supabase) não deve mexer nas telas.

import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

export type LngLat = [number, number]
export type BBox = [number, number, number, number]

export interface Municipality {
  code: string // código IBGE de 7 dígitos
  name: string
  uf: string
  population: number | null
}

export interface DataStamp {
  source: string
  fetchedAt: string // ISO, última atualização do cache
  isDemo: boolean
}

export type AreaFeature = Feature<Polygon | MultiPolygon, { name?: string; code?: string; source: string }>

/** Municípios, contornos e bairros. */
export interface TerritoryProvider {
  searchMunicipalities(query: string, limit?: number): Municipality[]
  getMunicipality(code: string): Municipality | undefined
  /** Contorno do município: cache local primeiro, depois a API de Malhas do IBGE. */
  getOutline(code: string, signal?: AbortSignal): Promise<AreaFeature | undefined>
  getDistricts(municipalityCode: string): FeatureCollection<Polygon | MultiPolygon> | undefined
  stamp(): DataStamp
}

/** Série mensal de buscas para uma família de produtos num município. */
export interface MonthlySearches {
  month: string // AAAA-MM
  searches: number | null
}

export interface SearchMetric {
  municipalityCode: string
  productId: string
  /** Média mensal da janela; null quando a fonte não tem leitura. */
  monthlyAverage: number | null
  series: MonthlySearches[] | null // null quando só a média está disponível
  window: { from: string; to: string }
  coverage: number // 0–1, grupos válidos / previstos
  method: 'sum_of_group_averages' | 'series_average'
}

/** Volume de buscas por produto (demo sintético, CSV autorizado ou Google Ads API). */
export interface SearchMetricsProvider {
  getMetrics(municipalityCode: string, productIds: string[], signal?: AbortSignal): Promise<SearchMetric[]>
  stamp(): DataStamp
}

export type BusinessSegment =
  | 'salao'
  | 'esmalteria'
  | 'estudio_beleza'
  | 'maquiagem'
  | 'sobrancelha'
  | 'academia'
  | 'estudio_treino'
  | 'loja_esportiva'

export interface Business {
  id: string // ID estável da fonte
  name: string
  segment: BusinessSegment
  position: LngLat
  districtName: string | null
  commercialChannel: string | null // site ou perfil comercial; telefone sozinho não habilita envio
  source: string
  isDemo: boolean
}

export type AreaQuery =
  | { kind: 'district'; municipalityCode: string; districtName: string }
  | { kind: 'radius'; center: LngLat; meters: number }

/** Estabelecimentos compatíveis (demo, OpenStreetMap/Overpass, Overture). */
export interface PlacesProvider {
  findBusinesses(area: AreaQuery, segments: BusinessSegment[], signal?: AbortSignal): Promise<Business[]>
  stamp(): DataStamp
}
