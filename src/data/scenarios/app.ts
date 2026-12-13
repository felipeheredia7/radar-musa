import type { Scenario } from './types'
import { velmoraProducts } from '../catalog/velmora'
import { monthRange } from './months'
import { todayInBrazil } from './history'

// Configuração de produção: catálogo Velmora e janela dos últimos 12 meses completos.
// Buscas, locais e bairros vêm das fontes reais (Google Ads, Overture); nada aqui é dado de demonstração.

function lastCompleteMonths(today: string, count = 12): string[] {
  const [y, m] = today.split('-').map(Number)
  const end = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const startIndex = y * 12 + (m - 1) - count
  const start = `${Math.floor(startIndex / 12)}-${String((startIndex % 12) + 1).padStart(2, '0')}`
  return monthRange(start, end)
}

export const appScenario: Scenario = {
  id: 'msa',
  label: 'Radar Musa',
  months: lastCompleteMonths(todayInBrazil()),
  products: velmoraProducts,
  cities: [],
  metrics: [],
}
