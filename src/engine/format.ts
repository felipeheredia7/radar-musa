// Apresentação em pt-BR. O arredondamento acontece só aqui.

const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const one = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const DASH = '—'

export function fmtInt(n: number | null | undefined): string {
  return n == null || Number.isNaN(n) ? DASH : int.format(Math.round(n))
}

export function fmtTrend(pct: number | null | undefined): string {
  if (pct == null || Number.isNaN(pct)) return DASH
  const r = Math.round(pct * 10) / 10
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${one.format(Math.abs(r))}%`
}

export function fmtPct(ratio: number | null | undefined): string {
  return ratio == null || Number.isNaN(ratio) ? DASH : `${int.format(Math.round(ratio * 100))}%`
}

export function fmtIntensity(n: number | null | undefined): string {
  return n == null || Number.isNaN(n) ? DASH : one.format(Math.round(n * 10) / 10)
}

const monthNames = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "2026-11" → "nov/26" */
export function fmtMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  return `${monthNames[mo - 1]}/${String(y).slice(2)}`
}

/** "dez/25 a nov/26" */
export function fmtWindow(from: string, to: string): string {
  return `${fmtMonth(from)} a ${fmtMonth(to)}`
}
