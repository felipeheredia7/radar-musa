import type { Scenario, ScenarioMetric } from './types'
import { velmoraProducts } from '../catalog/velmora'
import { SCENARIO_MONTHS } from './months'

// Cenário MSA · dezembro de 2025 a novembro de 2026 (seção 7).
// Todos os números são sintéticos e servem só à demonstração.

const POA = '4314902'
const CXS = '4305108'
const GRA = '4309100'

// Médias sintéticas das demais linhas do catálogo, abaixo do líder de cada cidade
// para manter a história da demonstração (Body Splash, Creatina Gummy e Gloss na frente).
const CATALOG_AVERAGES: Record<string, [poa: number, cxs: number, gra: number]> = {
  'VEL-CG-GYM': [1600, 780, 70],
  'VEL-VB-DRK': [1400, 470, 110],
  'VEL-HH-CAP': [1300, 450, 140],
  'VEL-VB-CAP': [980, 390, 60],
  'VEL-CL-GLW': [890, 300, 120],
  'VEL-SK-FIT': [760, 330, 80],
  'VEL-CZ-INT': [640, 240, 50],
  'VEL-VP-PSB': [520, 210, 40],
  'VEL-CM-GEL': [430, 180, 100],
  'VEL-QM-BEB': [350, 140, 30],
}

const catalogMetrics: ScenarioMetric[] = Object.entries(CATALOG_AVERAGES).flatMap(([productId, values]) =>
  [POA, CXS, GRA].map((cityCode, i) => ({ cityCode, productId, average: values[i] })),
)

export const msaScenario: Scenario = {
  id: 'msa',
  label: 'MSA',
  // Os três produtos da cena de 90 s ficam sempre à vista no rodapé (seção 1).
  featured: ['VEL-BS-DGI', 'VEL-GL-DOM', 'VEL-CR-GUM'],
  months: SCENARIO_MONTHS,
  // Catálogo padrão: só estas linhas da Velmora entram na leitura de demanda.
  products: velmoraProducts,
  // Populações fictícias da referência v1, como pede a seção 7.
  cities: [
    { code: POA, name: 'Porto Alegre', uf: 'RS', population: 1_330_000 },
    { code: CXS, name: 'Caxias do Sul', uf: 'RS', population: 480_000 },
    { code: GRA, name: 'Gramado', uf: 'RS', population: 40_000 },
  ],
  metrics: [
    {
      cityCode: POA,
      productId: 'VEL-BS-DGI',
      average: 2400,
      series: [1900, 2000, 2100, 2200, 2200, 2300, 2300, 2400, 2500, 2800, 3000, 3100],
    },
    { cityCode: POA, productId: 'VEL-GL-DOM', average: 1750 },
    { cityCode: POA, productId: 'VEL-CR-GUM', average: 1150 },
    { cityCode: CXS, productId: 'VEL-BS-DGI', average: 640 },
    { cityCode: CXS, productId: 'VEL-GL-DOM', average: 510 },
    { cityCode: CXS, productId: 'VEL-CR-GUM', average: 920 },
    { cityCode: GRA, productId: 'VEL-BS-DGI', average: 160 },
    { cityCode: GRA, productId: 'VEL-GL-DOM', average: 230 },
    { cityCode: GRA, productId: 'VEL-CR-GUM', average: 90 },
    ...catalogMetrics,
  ],
  scene: {
    cityCode: POA,
    district: 'Moinhos de Vento',
    center: [-51.2025, -30.0252],
    zoom: 15.6,
    // Pontos cenográficos: nomes, posições e situação fictícios. Contato externo desativado.
    businesses: [
      {
        id: 'DEMO-A',
        name: 'Studio Aurora',
        segment: 'salao',
        position: [-51.2042, -30.025],
        districtName: 'Moinhos de Vento',
        commercialChannel: 'Perfil comercial no Instagram',
        source: 'Cenário de demonstração',
        isDemo: true,
        compatibleProducts: ['VEL-BS-DGI', 'VEL-GL-DOM', 'VEL-HH-CAP'],
      },
      {
        id: 'DEMO-B',
        name: 'Esmalteria Íris',
        segment: 'esmalteria',
        position: [-51.2026, -30.024],
        districtName: 'Moinhos de Vento',
        commercialChannel: 'Formulário no site',
        source: 'Cenário de demonstração',
        isDemo: true,
        compatibleProducts: ['VEL-BS-DGI', 'VEL-HH-CAP'],
      },
      {
        id: 'DEMO-C',
        name: 'Casa Violeta',
        segment: 'estudio_beleza',
        position: [-51.2008, -30.0264],
        districtName: 'Moinhos de Vento',
        commercialChannel: null, // sem canal: oferece "Planejar visita"
        source: 'Cenário de demonstração',
        isDemo: true,
        compatibleProducts: ['VEL-BS-DGI', 'VEL-GL-DOM', 'VEL-CL-GLW', 'VEL-CZ-INT', 'VEL-QM-BEB', 'VEL-SK-FIT'],
      },
      {
        id: 'DEMO-D',
        name: 'Movimento Sete',
        segment: 'academia',
        position: [-51.2036, -30.0271],
        districtName: 'Moinhos de Vento',
        commercialChannel: 'Perfil comercial no Instagram',
        source: 'Cenário de demonstração',
        isDemo: true,
        compatibleProducts: ['VEL-CR-GUM', 'VEL-CG-GYM', 'VEL-VB-DRK', 'VEL-VB-CAP', 'VEL-VP-PSB', 'VEL-SK-FIT', 'VEL-CM-GEL'],
      },
      {
        id: 'DEMO-E',
        name: 'Forma Sul',
        segment: 'estudio_treino',
        position: [-51.2012, -30.0234],
        districtName: 'Moinhos de Vento',
        commercialChannel: 'Perfil comercial no Instagram',
        source: 'Cenário de demonstração',
        isDemo: true,
        compatibleProducts: ['VEL-CR-GUM', 'VEL-CG-GYM', 'VEL-VB-DRK', 'VEL-CM-GEL', 'VEL-CL-GLW'],
      },
    ],
    // Histórico fictício anterior à cena: 30 dias completos, pessoas distintas por célula.
    history: [
      { district: 'Moinhos de Vento', productId: 'VEL-BS-DGI', interested: 17, buyers: 8 },
      { district: 'Moinhos de Vento', productId: 'VEL-GL-DOM', interested: 11, buyers: 5 },
      { district: 'Rio Branco', productId: 'VEL-BS-DGI', interested: 13, buyers: 6 },
      { district: 'Rio Branco', productId: 'VEL-GL-DOM', interested: 7, buyers: 3 },
    ],
    historyDays: 30,
    refs: { 'DEMO-A|VEL-BS-DGI': 'AU7K' },
  },
}
