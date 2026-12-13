// Ranking de interesse da seção 6:
// maior volume comparável, depois tendência válida decrescente, SKU como desempate.

export const COVERAGE_HIGHLIGHT = 0.7 // proposta inicial, a validar no piloto

export interface RankInput {
  productId: string
  monthlyAverage: number | null
  range?: [number, number] | null // faixa de origem, quando a fonte só entrega faixa
  trend: number | null
  coverage: number | null
}

export interface RankedItem extends RankInput {
  position: number
  /** Faixa sobreposta à do vizinho: empate técnico. */
  technicalTie: boolean
}

export interface Ranking {
  ranked: RankedItem[]
  /** Produtos sem leitura, exibidos em seção própria. */
  noReading: RankInput[]
  /** Líder só quando há volume positivo. */
  leaderId: string | null
  /** Destacar recomendação exige cobertura suficiente e líder sem empate técnico. */
  recommendation: 'highlight' | 'show' | 'open'
}

const comparable = (r: RankInput) => (r.range ? (r.range[0] + r.range[1]) / 2 : r.monthlyAverage)

const overlaps = (a: RankInput, b: RankInput) => {
  const ra = a.range ?? (a.monthlyAverage != null ? [a.monthlyAverage, a.monthlyAverage] : null)
  const rb = b.range ?? (b.monthlyAverage != null ? [b.monthlyAverage, b.monthlyAverage] : null)
  if (!ra || !rb || (!a.range && !b.range)) return false
  return ra[0] <= rb[1] && rb[0] <= ra[1]
}

export function rankProducts(items: RankInput[]): Ranking {
  const withReading = items.filter((i) => comparable(i) != null)
  const noReading = items.filter((i) => comparable(i) == null)

  const sorted = [...withReading].sort((a, b) => {
    const dv = (comparable(b) as number) - (comparable(a) as number)
    if (dv !== 0) return dv
    const ta = a.trend ?? -Infinity
    const tb = b.trend ?? -Infinity
    if (tb !== ta) return tb - ta
    return a.productId.localeCompare(b.productId)
  })

  const ranked: RankedItem[] = sorted.map((item, i) => ({
    ...item,
    position: i + 1,
    technicalTie: (i > 0 && overlaps(item, sorted[i - 1])) || (i < sorted.length - 1 && overlaps(item, sorted[i + 1])),
  }))

  const top = ranked[0]
  const allZero = !top || (comparable(top) as number) <= 0
  const leaderId = allZero ? null : top.productId

  let recommendation: Ranking['recommendation'] = 'open'
  if (leaderId) {
    const strong = (top.coverage ?? 0) >= COVERAGE_HIGHLIGHT && !top.technicalTie
    recommendation = strong ? 'highlight' : 'show'
  }

  return { ranked, noReading, leaderId, recommendation }
}
