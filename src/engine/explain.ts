import type { CityAnalysis } from './analysis'
import { fmtInt, fmtTrend, fmtWindow } from './format'

// Explicação em uma frase, montada por regras a partir dos números calculados (seção 6).
// É também a alternativa quando a IA falha: nunca inventa número, estoque ou promessa.

export function explainProduct(a: CityAnalysis, productId: string, productName: string, cityName: string): string {
  const p = a.products.find((x) => x.productId === productId)
  const r = a.ranking.ranked.find((x) => x.productId === productId)
  if (!p || !r || p.monthlyAverage == null) {
    return `Ainda não há leitura de busca para ${productName} em ${cityName}. Teste pela afinidade dos parceiros da região.`
  }
  const period = fmtWindow(a.window.from, a.window.to)
  const lead =
    r.position === 1 && a.ranking.leaderId === productId
      ? `${productName} é o mais buscado em ${cityName}`
      : `${productName} é o ${r.position}º mais buscado em ${cityName}`
  const trend =
    p.trend != null
      ? `, ${p.trend >= 0 ? 'em alta' : 'em queda'} de ${fmtTrend(Math.abs(p.trend)).replace('+', '')} no último trimestre`
      : ''
  return `${lead}: média de ${fmtInt(p.monthlyAverage)} buscas por mês de ${period}${trend}.`
}
