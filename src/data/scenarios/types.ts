import type { Business, BusinessSegment, LngLat } from '../../providers/types'

// Um cenário é um mundo de dados fechado. MSA e Referência v1 nunca se misturam (seção 7).

export type ScenarioId = 'msa' | 'v1'

export interface Product {
  id: string // SKU
  family: string
  name: string // nome público
  shortName: string
  /** Segmentos de parceiros por prioridade (1 = mais alta). Hipótese comercial editável. */
  partnerSegments: { segment: BusinessSegment; priority: number }[]
  /** Proposta resumida ao parceiro (seção 5). */
  partnerPitch: string
  /** Ilustração usada quando o produto não tem foto. */
  illustration: 'splash' | 'gloss' | 'gummy' | 'bottle'
  /** Foto da embalagem, relativa a public/ (ex.: products/vel-gl-dom.webp). */
  image?: string
  /** Dados do catálogo de origem (linha com seus sabores ou cores). */
  catalog?: ProductCatalog
}

export interface ProductVariant {
  catalogId: number // id do produto na loja Velmora (Hest)
  label: string // sabor, cor ou apresentação
  name: string
  description: string
  priceCents: number
  imageUrl: string
}

export interface ProductCatalog {
  source: string
  description: string
  /** Termos-semente para consultar o volume de buscas (Google Ads). */
  keywords: string[]
  variants: ProductVariant[]
}

export interface ScenarioCity {
  code: string // código IBGE
  name: string
  uf: string
  /** População do cenário. Na demo é fictícia, como manda a seção 7. */
  population: number
}

/** Média mensal por produto e cidade, opcionalmente com série mensal completa. */
export interface ScenarioMetric {
  cityCode: string
  productId: string
  average: number | null
  series?: number[] // alinhada com Scenario.months
  range?: [number, number] // quando a fonte só entrega faixa
}

export interface CustomerHistoryRow {
  district: string
  productId: string
  interested: number
  buyers: number
}

export interface DemoBusiness extends Business {
  compatibleProducts: string[]
}

export interface Scenario {
  id: ScenarioId
  label: string
  /** Produtos do roteiro, sempre os primeiros do rodapé (na ordem do ranking entre si). O ranking completo não muda. */
  featured?: string[]
  months: string[] // AAAA-MM, meses completos da janela
  products: Product[]
  cities: ScenarioCity[]
  metrics: ScenarioMetric[]
  /** Local da cena de prospecção (só no cenário MSA). */
  scene?: {
    cityCode: string
    district: string
    center: LngLat
    zoom: number
    businesses: DemoBusiness[]
    history: CustomerHistoryRow[]
    historyDays: number
    /** Referências fixas da cena, para a gravação ser repetível (parceiro|produto → ref). */
    refs?: Record<string, string>
  }
}
