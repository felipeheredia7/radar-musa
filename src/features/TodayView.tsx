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
  onResolveRequest: (id: string) => void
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
                      <button type="button" className="btn-ghost" onClick={() => p.onResolveRequest(t.request.id)}>
                        Marcar atendida
                      </button>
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
            As sugestões de locais para {p.product.shortName}
            {p.district ? ` em ${p.district}` : ''} acabaram. Tente uma região vizinha ou troque o produto no rodapé.
          </p>
          {otherDistricts.map((d) => (
            <button key={d} type="button" className="btn-ghost" onClick={() => p.onPickDistrict(d)}>
              Ver {d}
            </button>
          ))}
        </div>
      )}

      <div className="today__foot">
        <button type="button" className="btn-link" aria-pressed={p.tomorrow} onClick={() => p.onTomorrow(!p.tomorrow)}>
          {p.tomorrow ? 'Voltar para hoje' : 'Ver fila de amanhã'}
        </button>
        <button type="button" className="btn-ghost" onClick={p.onWeekly}>
          Meu radar da semana
        </button>
        <button type="button" className="btn-link" onClick={p.onReset}>
          Limpar dados deste aparelho
        </button>
      </div>
    </div>
  )
}
