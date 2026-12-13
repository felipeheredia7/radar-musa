/** Lista de meses AAAA-MM de `from` até `to`, inclusive. */
export function monthRange(from: string, to: string): string[] {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  const out: string[] = []
  let y = fy
  let m = fm
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

/** Janela comum dos dois cenários: dezembro de 2025 a novembro de 2026. */
export const SCENARIO_MONTHS = monthRange('2025-12', '2026-11')
