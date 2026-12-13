import type { AreaCell } from './events'

// Proteção de poucos dados (seção 4): grupos com menos de K pessoas distintas não aparecem.
// Também evita dedução por subtração entre totais e filtros (supressão complementar).

export const MIN_PEOPLE = 5 // limiar inicial proposto, a revalidar no piloto

export interface ShownCell extends Omit<AreaCell, 'interested' | 'buyers' | 'orders'> {
  interested: number | null // null = suprimido
  buyers: number | null
  orders: number | null
}

/**
 * Suprime cada contagem abaixo do limiar. Pedidos seguem a supressão de compradoras,
 * porque pedidos < 5 revelariam compradoras < 5.
 * Com `totalsVisible`, uma linha (bairro) com exatamente um valor suprimido na etapa
 * ganha uma segunda supressão no menor valor restante, para o total não revelar o oculto.
 */
export function suppressCells(cells: AreaCell[], opts: { k?: number; totalsVisible?: boolean } = {}): ShownCell[] {
  const k = opts.k ?? MIN_PEOPLE
  const shown: ShownCell[] = cells.map((c) => {
    const buyers = c.buyers >= k ? c.buyers : null
    return {
      ...c,
      interested: c.interested >= k ? c.interested : null,
      buyers,
      orders: buyers == null ? null : c.orders,
    }
  })

  if (opts.totalsVisible) {
    for (const stage of ['interested', 'buyers'] as const) {
      const byDistrict = new Map<string, ShownCell[]>()
      for (const c of shown) byDistrict.set(c.district, [...(byDistrict.get(c.district) ?? []), c])
      for (const row of byDistrict.values()) {
        const hidden = row.filter((c) => c[stage] == null)
        const visible = row.filter((c) => c[stage] != null)
        if (hidden.length === 1 && visible.length >= 1) {
          const smallest = visible.reduce((a, b) => ((a[stage] as number) <= (b[stage] as number) ? a : b))
          smallest[stage] = null
          if (stage === 'buyers') smallest.orders = null
        }
      }
    }
  }
  return shown
}
