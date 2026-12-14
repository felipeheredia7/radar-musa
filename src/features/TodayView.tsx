import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import type { Product } from '../data/scenarios/types'
import type { NextAction, TodayTask } from '../engine/today'

interface Props {
  todayLabel: string
  tomorrow: boolean
  onTomorrow: (v: boolean) => void
  tasks: TodayTask[]
  product: Product | null
  district: string | null
  districtNames: string[]
  next: NextAction | null
  onOpenTask: (t: TodayTask) => void
  onResolveRequest: (id: string, sold: boolean) => void
  products: Product[]
  allDistricts: string[]
  onAddRequest: (productId: string, district: string | null, note: string) => void
  onPickDistrict: (name: string) => void
  onNext: (a: NextAction) => void
  onWeekly: () => void
  onReset: () => void
  onClose: () => void
}

const KIND_LABEL: Record<TodayTask['kind'], string> = {
  request: 'Cliente esperando',
  followup: 'Retorno',
  kit: 'Parceria',
  suggestion: 'Novo local',
}

/** Fila Hoje: poucas tarefas, cada uma com motivo e ação (seção 2). */
export function TodayView(p: Props) {
  const groups: { kind: TodayTask['kind']; items: TodayTask[] }[] = (['request', 'followup', 'kit', 'suggestion'] as const)
    .map((kind) => ({ kind, items: p.tasks.filter((t) => t.kind === kind) }))
    .filter((g) => g.items.length)
  const suggestions = p.tasks.filter((t) => t.kind === 'suggestion').length
  const otherDistricts = p.districtNames.filter((d) => d !== p.district)

  return (
    <div className="panel-step today">
      <div className="panel-head">
        <p className="panel-eyebrow">
          {p.tomorrow ? 'Prévia de amanhã' : 'Hoje'} · {p.todayLabel}
        </p>
        <button type="button" className="panel-close" onClick={p.onClose} aria-label="Fechar painel">
          ×
        </button>
      </div>
      <h2 className="today__title">
        {p.tasks.length
          ? `${p.tasks.length} ${p.tasks.length === 1 ? 'tarefa' : 'tarefas'} para ${p.tomorrow ? 'amanhã' : 'hoje'}`
          : 'Nada pendente agora'}
      </h2>
      <p className="today__area">
        Área escolhida: <strong>{p.district ?? 'nenhum bairro'}</strong>
        {p.product && (
          <>
            {' '}
            · <strong>{p.product.shortName}</strong>
          </>
        )}
      </p>

      {p.next && (
        <motion.div className="insight" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <p>{p.next.text}</p>
          <button type="button" className="btn-gold" onClick={() => p.onNext(p.next!)}>
            {p.next.cta}
          </button>
        </motion.div>
      )}

      <ol className="tasks" aria-label="Fila de hoje">
        {groups.map((g) => (
          <li key={g.kind} className="tasks__group">
            <p className="tasks__label">{KIND_LABEL[g.kind]}</p>
            <ul>
              {g.items.map((t, i) => (
                <motion.li
                  key={t.id}
                  className={`task is-${t.kind}`}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * i }}
                >
                  <div className="task__text">
                    <strong>{t.title}</strong>
                    <span>{t.reason}</span>
                  </div>
                  <div className="task__actions">
                    {t.kind === 'request' ? (
                      <>
                        <button type="button" className="btn-gold" onClick={() => p.onResolveRequest(t.request.id, true)}>
                          Vendi
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => p.onResolveRequest(t.request.id, false)}>
                          Atendi
                        </button>
                      </>
                    ) : (
                      <button type="button" className={t.kind === 'suggestion' && !t.reserved ? 'btn-ghost' : 'btn-gold'} onClick={() => p.onOpenTask(t)}>
                        {t.kind === 'followup'
                          ? 'Abrir proposta'
                          : t.kind === 'kit'
                            ? 'Abrir kit'
                            : t.reserved
                              ? 'Continuar'
                              : t.action === 'visit'
                                ? 'Planejar visita'
                                : 'Vou abordar'}
                      </button>
                    )}
                  </div>
                </motion.li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {p.product && suggestions === 0 && (
        <div className="empty">
          <p>
            {p.district
              ? `Sem outras sugestões para ${p.product.shortName} em ${p.district}. Tente outro bairro ou produto.`
              : `Escolha um bairro para ver onde divulgar ${p.product.shortName}.`}
          </p>
          {otherDistricts.map((d) => (
            <button key={d} type="button" className="btn-ghost" onClick={() => p.onPickDistrict(d)}>
              Ver {d}
            </button>
          ))}
        </div>
      )}

      <NewRequest products={p.products} districts={p.allDistricts} defaultProduct={p.product?.id ?? null} onAdd={p.onAddRequest} />
      <div className="today__foot">
        <button type="button" className="btn-link" aria-pressed={p.tomorrow} onClick={() => p.onTomorrow(!p.tomorrow)}>
          {p.tomorrow ? 'Voltar para hoje' : 'Ver fila de amanhã'}
        </button>
        <button type="button" className="btn-ghost" onClick={p.onWeekly}>
          Meu radar da semana
        </button>
        <button type="button" className="btn-link" onClick={p.onReset}>
          Sair da conta
        </button>
      </div>
    </div>
  )
}

/** Registro rápido de um pedido ou pergunta de cliente: produto, bairro e o que ela quer. */
function NewRequest(p: { products: Product[]; districts: string[]; defaultProduct: string | null; onAdd: (productId: string, district: string | null, note: string) => void }) {
  const [picked, setProductId] = useState<string | null>(null)
  const productId = picked ?? p.defaultProduct ?? p.products[0]?.id ?? ''
  const [district, setDistrict] = useState('')
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!productId) return
    p.onAdd(productId, district.trim() || null, note)
    setProductId(null)
    setNote('')
    setDistrict('')
    setDone(true)
  }
  return (
    <details className="more new-request" onToggle={() => setDone(false)}>
      <summary>Registrar pedido de cliente</summary>
      <form className="new-request__form" onSubmit={submit}>
        <label>
          Produto
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            {p.products.map((x) => (
              <option key={x.id} value={x.id}>
                {x.shortName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bairro da cliente
          <input list="new-request-districts" value={district} maxLength={80} onChange={(e) => setDistrict(e.target.value)} placeholder="Opcional" />
          <datalist id="new-request-districts">
            {p.districts.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>
        <label>
          O que ela pediu
          <input value={note} maxLength={120} required onChange={(e) => setNote(e.target.value)} placeholder="Ex.: quer receber no sábado" />
        </label>
        <button type="submit" className="btn-gold">
          Registrar
        </button>
        {done && (
          <p className="new-request__ok" role="status">
            Pedido registrado. Ele aparece em Cliente esperando.
          </p>
        )}
      </form>
    </details>
  )
}
