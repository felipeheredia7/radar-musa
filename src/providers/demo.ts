import type { Scenario } from '../data/scenarios/types'
import { analyzeCity } from '../engine/analysis'
import { isCompatible } from '../engine/partners'
import { normalize } from './territory'
import type { Business, BusinessSegment, PlacesProvider, SearchMetric, SearchMetricsProvider } from './types'

// Provedores de demonstração: leem o cenário e passam pelo mesmo motor de cálculo.
// Trocar por Google Ads (buscas) ou OpenStreetMap (parceiros) não muda a interface.

const stamp = (scenario: Scenario) => ({
  source: `Cenário ${scenario.label} · dados sintéticos`,
  fetchedAt: '2026-12-01T00:00:00-03:00',
  isDemo: true,
})

export function demoSearchMetrics(scenario: Scenario): SearchMetricsProvider {
  return {
    async getMetrics(code, productIds) {
      const a = analyzeCity(scenario, code)
      if (!a) return [] // município sem cobertura no cenário
      return a.products
        .filter((p) => productIds.includes(p.productId))
        .map<SearchMetric>((p) => ({
          municipalityCode: code,
          productId: p.productId,
          monthlyAverage: p.monthlyAverage,
          series: p.series ? p.series.map((s) => ({ month: s.month, searches: s.value })) : null,
          window: a.window,
          coverage: p.coverage ?? 0,
          method: p.method === 'series_average' ? 'series_average' : 'sum_of_group_averages',
        }))
    },
    stamp: () => stamp(scenario),
  }
}

export function demoPlaces(scenario: Scenario): PlacesProvider {
  return {
    async findBusinesses(area, segments) {
      const scene = scenario.scene
      if (!scene) return []
      let list: Business[] = scene.businesses
      if (area.kind === 'district') {
        if (area.municipalityCode !== scene.cityCode || normalize(area.districtName) !== normalize(scene.district)) return []
      }
      if (segments.length) list = list.filter((b) => segments.includes(b.segment as BusinessSegment))
      return list
    },
    stamp: () => stamp(scenario),
  }
}

/** Atalho da cena: negócios compatíveis com um produto, na ordem estável dos IDs. */
export function sceneBusinessesFor(scenario: Scenario, productId: string): Business[] {
  const product = scenario.products.find((p) => p.id === productId)
  if (!product || !scenario.scene) return []
  return scenario.scene.businesses.filter((b) => isCompatible(product, b))
}
