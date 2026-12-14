import { useMemo } from 'react'
import type { Scenario } from '../data/scenarios'
import { analyzeCity } from '../engine/analysis'
import { fmtInt, fmtIntensity, fmtTrend, fmtWindow } from '../engine/format'

interface Props {
  scenario: Scenario
  cityCode: string
  cityName: string
  /** Produto destacado na seleção (Fase 4 usa para sincronizar com o mapa). */
  selectedId?: string | null
  onSelect?: (productId: string) => void
}

/**
 * Ranking de interesse da cidade. O volume é sempre municipal e vem identificado:
 * fonte, período e cobertura ficam visíveis (seção 6).
 */
export function RankingList({ scenario, cityCode, cityName, selectedId, onSelect }: Props) {
  const analysis = useMemo(() => analyzeCity(scenario, cityCode), [scenario, cityCode])
  const name = (id: string) => scenario.products.find((p) => p.id === id)?.shortName ?? id

  const choices = (ids: string[]) => (
    <div className="districts__chips">
      {ids.map((id) => (
        <button type="button" key={id} aria-pressed={selectedId === id}
          className={selectedId === id ? 'chip is-on' : 'chip'} onClick={() => onSelect?.(id)}>
          {name(id)}
        </button>
      ))}
    </div>
  )

  if (!analysis) {
    return (
      <div className="ranking ranking--empty">
        <p className="ranking__title">Buscas em {cityName}</p>
        <p>Sem dados de busca no momento. Escolha um produto para encontrar parceiros.</p>
        {choices(scenario.products.map((p) => p.id))}
      </div>
    )
  }

  const { ranking, window } = analysis
  return (
    <div className="ranking">
      <div className="ranking__head">
        <p className="ranking__title">Buscas em {cityName}</p>
        <p className="ranking__meta">
          Média por mês · {fmtWindow(window.from, window.to)}
        </p>
      </div>
      <ol className="ranking__list">
        {ranking.ranked.map((r) => {
          const a = analysis.products.find((p) => p.productId === r.productId)!
          const leader = r.productId === ranking.leaderId && ranking.recommendation === 'highlight'
          return (
            <li key={r.productId}>
              <button
                type="button"
                className={`ranking__row${selectedId === r.productId ? ' is-selected' : ''}`}
                aria-pressed={selectedId === r.productId}
                onClick={() => onSelect?.(r.productId)}
              >
                <span className="ranking__pos">{r.position}</span>
                <span className="ranking__name">
                  {name(r.productId)}
                  {leader && <span className="ranking__badge">Mais buscado</span>}
                  {r.technicalTie && <span className="ranking__tie">Empate técnico</span>}
                </span>
                <span className="ranking__value">
                  {fmtInt(r.monthlyAverage)}
                  <small>/mês</small>
                </span>
                <span className="ranking__sub">
                  {a.trend != null ? `Tendência ${fmtTrend(a.trend)}` : 'Só a média disponível'} · {fmtIntensity(a.intensity)} por mil hab.
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {ranking.noReading.length > 0 && (
        <div className="ranking__none">
          <p>Sem leitura de busca neste período</p>
          {choices(ranking.noReading.map((r) => r.productId))}
        </div>
      )}
      {ranking.recommendation === 'open' && <p className="ranking__open">Sem volume suficiente para recomendar um produto aqui.</p>}
    </div>
  )
}
