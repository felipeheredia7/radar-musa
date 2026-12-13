import type { Product, Scenario } from './types'
import { SCENARIO_MONTHS } from './months'

// Referência v1 · conferência do arquivo do copywriter (seção 7). Dados exclusivos de teste.

const POA = '4314902'
const CXS = '4305108'
const GRA = '4309100'

const p = (id: string, name: string): Product => ({
  id,
  family: id,
  name,
  shortName: name,
  partnerSegments: [],
  partnerPitch: '',
  illustration: 'bottle',
})

// Ordem fixa dos produtos.
const products = [
  p('P01', 'Perfume masculino'),
  p('P02', 'Perfume feminino'),
  p('P03', 'Kit presente'),
  p('P04', 'Hidratante corporal'),
  p('P05', 'Kit de cuidados pessoais'),
]

const averages: Record<string, number[]> = {
  [POA]: [8400, 5200, 2800, 1400, 600],
  [CXS]: [1800, 3200, 1200, 700, 400],
  [GRA]: [130, 180, 420, 90, 210],
}

export const V1_P01_POA_SERIES = [7000, 6800, 7200, 7400, 7800, 8000, 8200, 8400, 8800, 9500, 10400, 11300]

export const v1Scenario: Scenario = {
  id: 'v1',
  label: 'Referência v1',
  months: SCENARIO_MONTHS,
  products,
  cities: [
    { code: POA, name: 'Porto Alegre', uf: 'RS', population: 1_330_000 },
    { code: CXS, name: 'Caxias do Sul', uf: 'RS', population: 480_000 },
    { code: GRA, name: 'Gramado', uf: 'RS', population: 40_000 },
  ],
  metrics: Object.entries(averages).flatMap(([cityCode, values]) =>
    values.map((average, i) => ({
      cityCode,
      productId: products[i].id,
      average,
      series: cityCode === POA && i === 0 ? V1_P01_POA_SERIES : undefined,
    })),
  ),
}
