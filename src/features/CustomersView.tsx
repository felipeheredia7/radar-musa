import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Product } from '../data/scenarios/types'
import type { ShownCell } from '../engine/suppression'
import { MIN_PEOPLE } from '../engine/suppression'
import type { NextAction } from '../engine/today'

export type Ordering = 'interested' | 'buyers'

interface Props {
  products: Product[]
  cells: ShownCell[]
  days: 30 | 90
  windowLabel: string
  coverageNote: string | null
  unknownRegion: number
  district: string | null
  districtNames: string[]
  productId: string | null
  hasHistory: boolean
  next: NextAction | null
  onDays: (d: 30 | 90) => void
  onDistrict: (d: string) => void
  onProduct: (id: string) => void
  onNext: (a: NextAction) => void
  onClose: () => void
}

/** Minhas clientes (seção 4): duas ordenações locais, pessoas distintas, grupos pequenos ocultos. */
export function CustomersView(p: Props) {
  const [ordering, setOrdering] = useState<Ordering>('buyers')
  const [planning, setPlanning] = useState(false)

  const rows = p.products
    .map((prod) => ({ prod, cell: p.cells.find((c) => c.district === p.district && c.productId === prod.id) }))
    .filter((r) => r.cell)
    .sort((a, b) => (b.cell![ordering] ?? -1) - (a.cell![ordering] ?? -1) || a.prod.shortName.localeCompare(b.prod.shortName))

  const unit = (n: number) =>
    ordering === 'buyers' ? (n === 1 ? 'compradora' : 'compradoras') : n === 1 ? 'interessada' : 'interessadas'

  return (
    <div className="panel-step customers">
      <div className="panel-head">
        <p className="panel-eyebrow">Minhas clientes</p>
        <button type="button" className="panel-close" onClick={p.onClose} aria-label="Fechar painel">
          ×
        </button>
      </div>
      <h2 className="today__title">Onde suas clientes estão</h2>

      <fieldset className="segmented">
        <legend>Período</legend>
        {([30, 90] as const).map((d) => (
          <label key={d} className={p.days === d ? 'is-on' : undefined}>
            <input type="radio" name="period" checked={p.days === d} onChange={() => p.onDays(d)} />
            Últimos {d} dias
          </label>
        ))}
      </fieldset>
      <p className="customers__window">
        {p.windowLabel} · dias completos{p.coverageNote ? ` · ${p.coverageNote}` : ''}
      </p>

      {!p.hasHistory ? (
        <div className="empty">
          <p>Sua carteira ainda não tem clientes com bairro informado aqui. Quando você registrar conversas e pedidos, eles aparecem neste mapa.</p>
        </div>
      ) : (
        <>
          <div className="districts__chips" role="radiogroup" aria-label="Bairro">
            {p.districtNames.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={p.district === d} className={`chip${p.district === d ? ' is-on' : ''}`} onClick={() => p.onDistrict(d)}>
                {d}
              </button>
            ))}
          </div>

          <div className="tabs" role="tablist" aria-label="Ordenação">
            <button type="button" role="tab" aria-selected={ordering === 'interested'} onClick={() => setOrdering('interested')}>
              Mais procurados por minhas clientes
            </button>
            <button type="button" role="tab" aria-selected={ordering === 'buyers'} onClick={() => setOrdering('buyers')}>
              Mais comprados
            </button>
          </div>

          <ul className="cust-rows" aria-live="polite">
            {rows.map(({ prod, cell }) => {
              const v = cell![ordering]
              return (
                <li key={prod.id}>
                  <button type="button" className={`cust-row${p.productId === prod.id ? ' is-on' : ''}`} onClick={() => p.onProduct(prod.id)}>
                    <span>{prod.shortName}</span>
                    <strong>{v == null ? `menos de ${MIN_PEOPLE}` : `${v} ${unit(v)}`}</strong>
                  </button>
                </li>
              )
            })}
            {rows.length === 0 && <li className="cust-rows__none">Nenhum registro neste bairro no período.</li>}
          </ul>

          <button type="button" className="btn-gold panel-cta" onClick={() => setPlanning(true)}>
            Planejar próxima ação
          </button>
          <AnimatePresence>
            {planning && (
              <motion.div className="insight" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {p.next ? (
                  <>
                    <p>{p.next.text}</p>
                    <button type="button" className="btn-gold" onClick={() => p.onNext(p.next!)}>
                      {p.next.cta}
                    </button>
                  </>
                ) : (
                  <p>Ainda não há compradoras suficientes deste produto para sugerir um bairro. Escolha outro produto no rodapé.</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  )
}
