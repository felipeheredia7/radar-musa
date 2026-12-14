import { areaName } from '../providers/territory'
import { useEffect, type KeyboardEvent } from 'react'
import type { Product } from '../data/scenarios/types'
import type { CityAnalysis } from '../engine/analysis'
import { fmtInt } from '../engine/format'
import { ProductArt } from './ProductArt'

interface Props {
  products: Product[]
  analysis: CityAnalysis | null
  cityName: string
  selectedId: string | null
  /** Contagem de parceiros compatíveis no bairro escolhido. */
  partnerCounts: Record<string, number> | null
  district: string | null
  /** Produtos fixados no início do rodapé. */
  featured?: string[]
  onSelect: (id: string) => void
}

/**
 * Embalagens no rodapé (seção 1). Grupo de rádio: setas trocam o produto.
 * Rótulos: "Buscas em {cidade}" (municipal) e "N parceiros em {bairro}" (local).
 */
export function ProductFooter({ products, analysis, cityName, selectedId, partnerCounts, district, featured = [], onSelect }: Props) {
  // Ordem do ranking de interesse; produtos sem leitura vão para o fim.
  const ranked = analysis ? [...analysis.ranking.ranked.map((r) => r.productId), ...analysis.ranking.noReading.map((r) => r.productId)] : products.map((p) => p.id)
  // Os produtos da cena vêm primeiro, na ordem do ranking entre si; os demais seguem o ranking.
  const order = [...ranked.filter((id) => featured.includes(id)), ...ranked.filter((id) => !featured.includes(id))]
  const list = order.map((id) => products.find((p) => p.id === id)!).filter(Boolean)

  useEffect(() => {
    if (!selectedId) return
    const card = document.getElementById(`product-${selectedId}`)
    const strip = card?.parentElement
    if (!card || !strip) return
    const left = card.offsetLeft - strip.scrollLeft
    if (left < 0 || left + card.offsetWidth > strip.clientWidth) {
      strip.scrollTo({ left: card.offsetLeft - 16 })
    }
  }, [selectedId])

  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = list[(i + d + list.length) % list.length]
    onSelect(next.id)
    requestAnimationFrame(() => document.getElementById(`product-${next.id}`)?.focus())
  }

  return (
    <div className="product-footer" role="radiogroup" aria-label="Produto">
      {list.map((p, i) => {
        const a = analysis?.products.find((x) => x.productId === p.id)
        const selected = p.id === selectedId
        const count = partnerCounts?.[p.id]
        return (
          <button
            key={p.id}
            id={`product-${p.id}`}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (!selectedId && i === 0) ? 0 : -1}
            className={`product-card${selected ? ' is-selected' : ''}`}
            onClick={() => onSelect(p.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="product-card__art">
              {p.image ? (
                <img className="product-card__photo" src={`${import.meta.env.BASE_URL}${p.image}`} alt="" loading="lazy" decoding="async" />
              ) : (
                <ProductArt kind={p.illustration} size={56} />
              )}
            </span>
            <span className="product-card__body">
              <span className="product-card__name">{p.shortName}</span>
              <span className="product-card__metric">
                {a?.monthlyAverage == null ? 'Sem dados de busca' : <>
                  <strong>{fmtInt(a.monthlyAverage)}</strong> {a.monthlyAverage === 1 ? 'busca' : 'buscas'}/mês <span className="product-card__place">em {cityName}</span>
                </>}
              </span>
              {district && count != null && (
                <span className={`product-card__partners${count === 0 ? ' is-zero' : ''}`}>
                  {count === 1 ? '1 parceiro' : `${count} parceiros`} <span className="product-card__place">em {areaName(district, cityName)}</span>
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
