import { create } from 'zustand'
import { useEffect } from 'react'
import type { Scenario, ScenarioMetric } from '../data/scenarios/types'
import type { Municipality, SearchMetric, SearchMetricsProvider } from './types'

// Buscas reais do Google Ads (Keyword Planner), lidas pela rota local /api/buscas.
// O navegador nunca vê credenciais: só pede os volumes de uma cidade.
// Padrão do app (decisão para a gravação do webinário). ?buscas=demo volta às buscas fictícias.
// Locais, clientes e pedidos continuam fictícios.

export const LIVE_SEARCH = typeof location !== 'undefined' && new URLSearchParams(location.search).get('buscas') !== 'demo'

/** Só cenários com termos de busca no catálogo (o v1 do copywriter não tem). */
export const hasKeywords = (scenario: Scenario) => scenario.products.some((p) => p.catalog?.keywords?.length)

export interface CityVolumes {
  source: string
  fetchedAt: string
  geo: { resourceName: string; canonicalName: string }
  months: string[]
  products: { productId: string; average: number | null; series: (number | null)[]; terms: { text: string; average: number | null }[] }[]
  stale?: boolean
}

type Entry = { status: 'loading' } | { status: 'ok'; data: CityVolumes } | { status: 'error'; message: string }

export const useLiveSearch = create<{ byCity: Record<string, Entry> }>(() => ({ byCity: {} }))

const inflight = new Map<string, Promise<CityVolumes>>()

export function loadCityVolumes(city: Municipality, scenario: Scenario): Promise<CityVolumes> {
  const have = useLiveSearch.getState().byCity[city.code]
  if (have?.status === 'ok') return Promise.resolve(have.data)
  const running = inflight.get(city.code)
  if (running) return running
  const set = (e: Entry) => useLiveSearch.setState((s) => ({ byCity: { ...s.byCity, [city.code]: e } }))
  set({ status: 'loading' })
  const products = scenario.products.filter((p) => p.catalog?.keywords?.length).map((p) => ({ id: p.id, keywords: p.catalog!.keywords }))
  const job = fetch('/api/buscas', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city: { code: city.code, name: city.name, uf: city.uf }, products }),
  })
    .then(async (r) => {
      const j = (await r.json()) as CityVolumes & { error?: string }
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`)
      set({ status: 'ok', data: j })
      return j
    })
    .catch((e: unknown) => {
      set({ status: 'error', message: e instanceof Error ? e.message : 'Falha ao consultar o Google Ads' })
      throw e
    })
    .finally(() => inflight.delete(city.code))
  inflight.set(city.code, job)
  return job
}

/** Cenário com as buscas reais da cidade no lugar das sintéticas (mesmo motor de cálculo). */
export function withLiveMetrics(scenario: Scenario, city: Municipality, v: CityVolumes): Scenario {
  const base = scenario.cities.find((c) => c.code === city.code)
  const metrics: ScenarioMetric[] = v.products.map((p) => ({
    cityCode: city.code,
    productId: p.productId,
    average: p.average,
    series: p.series.every((x) => x == null) ? undefined : p.series.map((x) => x ?? 0),
  }))
  return {
    ...scenario,
    months: v.months,
    // População real do IBGE quando houver; senão, a do cenário.
    cities: [{ code: city.code, name: city.name, uf: city.uf, population: city.population ?? base?.population ?? 0 }],
    metrics,
  }
}

/** Cenário que a tela deve usar: o original, ou com as buscas reais da cidade já carregadas. */
export function useLiveScenario(scenario: Scenario, city: Municipality | null): Scenario {
  const entry = useLiveSearch((s) => (city ? s.byCity[city.code] : undefined))
  const code = city?.code
  useEffect(() => {
    // Uma tentativa por cidade; nova tentativa só quando a pessoa reabre a cidade.
    if (LIVE_SEARCH && city && hasKeywords(scenario) && !useLiveSearch.getState().byCity[city.code]) loadCityVolumes(city, scenario).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, scenario])
  if (!LIVE_SEARCH || !city || entry?.status !== 'ok' || !hasKeywords(scenario)) return scenario
  return withLiveMetrics(scenario, city, entry.data)
}

export function googleAdsMetrics(scenario: Scenario, cityOf: (code: string) => Municipality | undefined): SearchMetricsProvider {
  let last: CityVolumes | null = null
  return {
    async getMetrics(code, productIds) {
      const city = cityOf(code)
      if (!city) return []
      try {
        last = await loadCityVolumes(city, scenario)
      } catch {
        return []
      }
      return last.products
        .filter((p) => productIds.includes(p.productId))
        .map<SearchMetric>((p) => ({
          municipalityCode: code,
          productId: p.productId,
          monthlyAverage: p.average,
          series: p.series.map((s, i) => ({ month: last!.months[i], searches: s })),
          window: { from: last!.months[0], to: last!.months[last!.months.length - 1] },
          coverage: p.average == null ? 0 : 1,
          method: 'series_average',
        }))
    },
    stamp: () => ({
      source: last ? `Google Ads · Keyword Planner${last.stale ? ' (cache)' : ''}` : 'Google Ads · Keyword Planner',
      fetchedAt: last?.fetchedAt ?? new Date().toISOString(),
      isDemo: false,
    }),
  }
}

/** Erro da última consulta da cidade, para a etapa de buscas explicar o que houve. */
export const liveError = (code: string) => {
  const e = useLiveSearch.getState().byCity[code]
  return e?.status === 'error' ? e.message : null
}

/** A cidade está mostrando buscas reais agora (consulta ao Google concluída)? */
export const isLiveCity = (code: string | null | undefined) =>
  LIVE_SEARCH && !!code && useLiveSearch.getState().byCity[code]?.status === 'ok'

/**
 * Texto do selo: diz "reais" só para o que é real na tela agora.
 * Buscas: quando os números da cidade vieram do Google. Locais: quando o bairro mostrado vem do Overture.
 * Clientes, pedidos e mensagens são sempre fictícios.
 */
/** Locais na tela: reais (Overture), fictícios (bairro da cena) ou nenhum. */
export type PlacesShown = 'real' | 'fictional' | 'none'

export function badgeLabel(realSearch: boolean, places: PlacesShown = 'fictional') {
  if (realSearch && places === 'real') return 'Buscas e locais reais · clientes fictícios'
  if (realSearch && places === 'fictional') return 'Buscas reais · locais e clientes fictícios'
  if (realSearch) return 'Buscas reais · clientes fictícios'
  if (places === 'real') return 'Locais reais · buscas e clientes fictícios'
  return 'Demonstração · dados fictícios'
}

export const demoLabelFor = (code: string | null | undefined, places: PlacesShown = 'fictional') => badgeLabel(isLiveCity(code), places)

/** Versão reativa, para componentes. */
export function useIsLiveCity(code: string | null | undefined) {
  return useLiveSearch((s) => LIVE_SEARCH && !!code && s.byCity[code]?.status === 'ok')
}
