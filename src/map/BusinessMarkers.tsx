import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
import type { Business } from '../providers/types'
import { SEGMENT_ICON, SEGMENT_LABEL } from './segments'

// Marcadores dourados com ícone da atividade (seção 4).
// Ficam todos montados: trocar de produto só alterna visibilidade.
// Saída em 150 ms, entrada em 280 ms depois da saída (seção 3).



interface Props {
  map: MlMap | null
  businesses: Business[]
  visibleIds: Set<string>
  selectedId: string | null
  onSelect: (id: string) => void
}

export function BusinessMarkers({ map, businesses, visibleIds, selectedId, onSelect }: Props) {
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>())
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // Cria e remove marcadores quando a lista de negócios da área muda.
  useEffect(() => {
    if (!map) return
    const current = markers.current
    for (const b of businesses) {
      if (current.has(b.id)) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'biz-marker'
      el.dataset.id = b.id
      el.setAttribute('aria-label', `${b.name}, ${SEGMENT_LABEL[b.segment]}`)
      el.innerHTML = `
        <span class="biz-marker__body">
          <span class="biz-marker__pulse"></span>
          <span class="biz-marker__pin">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SEGMENT_ICON[b.segment]}</svg>
          </span>
          <span class="biz-marker__label">${b.name.replace(/</g, '&lt;')}</span>
        </span>`
      el.addEventListener('click', (ev) => {
        ev.stopPropagation()
        onSelectRef.current(b.id)
      })
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(b.position).addTo(map)
      current.set(b.id, { marker, el })
    }
    for (const [id, m] of current) {
      if (!businesses.some((b) => b.id === id)) {
        m.marker.remove()
        current.delete(id)
      }
    }
  }, [map, businesses])

  useEffect(() => {
    const current = markers.current
    return () => {
      for (const m of current.values()) m.marker.remove()
      current.clear()
    }
  }, [])

  // Visibilidade e seleção: só classes; a câmera não se move.
  useEffect(() => {
    for (const [id, { el }] of markers.current) {
      const visible = visibleIds.has(id)
      el.classList.toggle('is-visible', visible)
      el.classList.toggle('is-selected', visible && id === selectedId)
      el.tabIndex = visible ? 0 : -1
      el.setAttribute('aria-hidden', String(!visible))
      el.setAttribute('aria-pressed', String(id === selectedId))
    }
  }, [visibleIds, selectedId, businesses])

  return null
}
