// Indicadores de busca da seção 6 ("Regras verificáveis").
// Números ausentes ficam null; o arredondamento só acontece na apresentação.

export interface MonthValue {
  month: string // AAAA-MM
  value: number | null
}

const monthIndex = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return y * 12 + (mo - 1)
}

/** Remove meses repetidos (o último vence) e ordena. */
export function dedupeMonths(series: MonthValue[]): MonthValue[] {
  const byMonth = new Map<string, MonthValue>()
  for (const p of series) byMonth.set(p.month, p)
  return [...byMonth.values()].sort((a, b) => monthIndex(a.month) - monthIndex(b.month))
}

/** Mantém só meses completos: anteriores ao mês corrente da operação. */
export function completeMonths(series: MonthValue[], currentMonth: string): MonthValue[] {
  const cur = monthIndex(currentMonth)
  return dedupeMonths(series).filter((p) => monthIndex(p.month) < cur)
}

/** Média da série deduplicada de meses com leitura. null se nenhum mês tiver valor. */
export function seriesAverage(series: MonthValue[]): number | null {
  const vals = dedupeMonths(series)
    .map((p) => p.value)
    .filter((v): v is number => v != null)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export interface GroupAverage {
  canonicalGroupId: string
  average: number | null
}

/**
 * Soma as médias de grupos exclusivos. Um grupo compartilhado entra uma única vez.
 * null quando nenhum grupo tem leitura.
 */
export function sumGroupAverages(groups: GroupAverage[]): number | null {
  const seen = new Map<string, number | null>()
  for (const g of groups) if (!seen.has(g.canonicalGroupId)) seen.set(g.canonicalGroupId, g.average)
  const vals = [...seen.values()].filter((v): v is number => v != null)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0)
}

/**
 * Tendência = 100 × (média dos 3 últimos meses / média dos 3 anteriores − 1).
 * Exige seis meses completos consecutivos, todos com leitura, e base positiva.
 */
export function trendPct(series: MonthValue[]): number | null {
  const s = dedupeMonths(series)
  if (s.length < 6) return null
  const last6 = s.slice(-6)
  for (let i = 1; i < 6; i++) {
    if (monthIndex(last6[i].month) - monthIndex(last6[i - 1].month) !== 1) return null
  }
  if (last6.some((p) => p.value == null)) return null
  const v = last6.map((p) => p.value as number)
  const prev = (v[0] + v[1] + v[2]) / 3
  const last = (v[3] + v[4] + v[5]) / 3
  if (!(prev > 0)) return null
  return 100 * (last / prev - 1)
}

/** Intensidade = 1.000 × buscas mensais / população. */
export function intensity(monthlySearches: number | null, population: number | null): number | null {
  if (monthlySearches == null || population == null || !(population > 0)) return null
  return (1000 * monthlySearches) / population
}

/** Cobertura = grupos válidos / grupos previstos. */
export function coverage(validGroups: number, expectedGroups: number): number | null {
  if (!(expectedGroups > 0)) return null
  return Math.min(1, validGroups / expectedGroups)
}

/** Junta meses e valores alinhados. */
export function zipMonths(months: string[], values: (number | null)[]): MonthValue[] {
  return months.map((month, i) => ({ month, value: values[i] ?? null }))
}
