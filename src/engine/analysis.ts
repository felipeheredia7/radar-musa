import type { Scenario } from '../data/scenarios/types'
import { coverage, intensity, seriesAverage, trendPct, zipMonths, type MonthValue } from './metrics'
import { rankProducts, type Ranking } from './ranking'

// Análise de uma cidade: calcula os indicadores de cada produto ativo e o ranking.

export interface ProductAnalysis {
  productId: string
  monthlyAverage: number | null
  series: MonthValue[] | null // null quando só a média está disponível
  trend: number | null
  intensity: number | null
  coverage: number | null
  method: 'series_average' | 'reported_average' | 'none'
}

export interface CityAnalysis {
  scenarioId: Scenario['id']
  cityCode: string
  population: number | null
  window: { from: string; to: string }
  products: ProductAnalysis[]
  ranking: Ranking
  /** Soma das médias dos produtos (grupos disjuntos no cenário). */
  total: number | null
}

export function analyzeCity(scenario: Scenario, cityCode: string): CityAnalysis | null {
  const city = scenario.cities.find((c) => c.code === cityCode)
  if (!city) return null

  const products: ProductAnalysis[] = scenario.products.map((p) => {
    const m = scenario.metrics.find((x) => x.cityCode === cityCode && x.productId === p.id)
    if (!m) {
      return { productId: p.id, monthlyAverage: null, series: null, trend: null, intensity: null, coverage: 0, method: 'none' }
    }
    const series = m.series ? zipMonths(scenario.months, m.series) : null
    // Com série, a média sai da série deduplicada; sem série, vale a média informada.
    const avg = series ? seriesAverage(series) : m.average
    return {
      productId: p.id,
      monthlyAverage: avg,
      series,
      trend: series ? trendPct(series) : null,
      intensity: intensity(avg, city.population),
      coverage: coverage(avg == null ? 0 : 1, 1),
      method: series ? 'series_average' : avg == null ? 'none' : 'reported_average',
    }
  })

  const ranking = rankProducts(
    products.map((a) => ({
      productId: a.productId,
      monthlyAverage: a.monthlyAverage,
      trend: a.trend,
      coverage: a.coverage,
      range: scenario.metrics.find((x) => x.cityCode === cityCode && x.productId === a.productId)?.range ?? null,
    })),
  )

  const vals = products.map((a) => a.monthlyAverage).filter((v): v is number => v != null)
  return {
    scenarioId: scenario.id,
    cityCode,
    population: city.population,
    window: { from: scenario.months[0], to: scenario.months[scenario.months.length - 1] },
    products,
    ranking,
    total: vals.length ? vals.reduce((a, b) => a + b, 0) : null,
  }
}
