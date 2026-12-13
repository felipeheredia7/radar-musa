import { describe, expect, it } from 'vitest'
import { scenarios } from '../data/scenarios'
import { analyzeCity } from '../engine/analysis'
import { withLiveMetrics, type CityVolumes } from './googleAds'

const POA = { code: '4314902', name: 'Porto Alegre', uf: 'RS', population: 1_389_322 }
const months = Array.from({ length: 12 }, (_, i) => `${i === 0 ? 2025 : 2026}-${String(i === 0 ? 12 : i).padStart(2, '0')}`)
const vols: CityVolumes = {
  source: 'Google Ads · Keyword Planner',
  fetchedAt: '2026-12-13T04:00:00Z',
  geo: { resourceName: 'geoTargetConstants/1001686', canonicalName: 'Porto Alegre,State of Rio Grande do Sul,Brazil' },
  months,
  products: [
    { productId: 'VEL-BS-DGI', average: 5045, series: Array(12).fill(5045), terms: [] },
    { productId: 'VEL-GL-DOM', average: 114, series: Array(12).fill(114), terms: [] },
    { productId: 'VEL-CR-GUM', average: null, series: Array(12).fill(null), terms: [] },
  ],
}

describe('buscas reais sobre o cenário', () => {
  it('troca as métricas da cidade e mantém produtos, cena e destaques', () => {
    const base = scenarios.msa
    const live = withLiveMetrics(base, POA, vols)
    expect(live.products).toBe(base.products)
    expect(live.scene).toBe(base.scene)
    expect(live.featured).toEqual(base.featured)
    expect(live.months).toEqual(months)
    const a = analyzeCity(live, POA.code)!
    const bs = a.products.find((p) => p.productId === 'VEL-BS-DGI')!
    expect(bs.monthlyAverage).toBe(5045)
    expect(a.population).toBe(1_389_322)
    // Sem leitura do Google: média vazia, não zero inventado.
    expect(a.products.find((p) => p.productId === 'VEL-CR-GUM')!.monthlyAverage).toBeNull()
  })

  it('não altera o cenário original da demonstração', () => {
    const before = analyzeCity(scenarios.msa, POA.code)!.products.find((p) => p.productId === 'VEL-BS-DGI')!.monthlyAverage
    withLiveMetrics(scenarios.msa, POA, vols)
    expect(analyzeCity(scenarios.msa, POA.code)!.products.find((p) => p.productId === 'VEL-BS-DGI')!.monthlyAverage).toBe(before)
  })
})
