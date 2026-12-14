import { useEffect, useEffectEvent, useMemo } from 'react'
import { Marker, type Map as MlMap } from 'maplibre-gl'
import type { Business } from '../providers/types'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { SEGMENT_ICON, SEGMENT_LABEL } from './segments'
import { groupPins } from './groupPins'

interface Props {
  map: MlMap
  businesses: Business[]
  visibleIds: Set<string>
  selectedId: string | null
  onSelect: (id: string) => void
}

export function BusinessMarkers({ map, businesses, visibleIds, selectedId, onSelect }: Props) {
  const reduced = useReducedMotion()
  const select = useEffectEvent(onSelect)
  const visible = useMemo(() => businesses.filter((b) => visibleIds.has(b.id)), [businesses, visibleIds])

  useEffect(() => {
    if (!visible.length) return
    const pins = visible.map((business) => {
      const { id, name, segment, position } = business
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'biz-marker'
      el.dataset.id = id
      el.innerHTML = `
        <span class="biz-marker__body">
          <span class="biz-marker__pulse"></span>
          <span class="biz-marker__pin">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SEGMENT_ICON[segment]}</svg>
          </span>
          <span class="biz-marker__label"></span>
        </span>`
      el.querySelector('.biz-marker__label')!.textContent = name
      el.addEventListener('click', (event) => {
        event.stopPropagation()
        if (el.dataset.count && map.getZoom() < 18) {
          map.easeTo({ center: position, zoom: Math.min(18, map.getZoom() + 2), duration: reduced ? 0 : 300 })
        } else {
          select(id)
        }
      })
      const marker = new Marker({ element: el, anchor: 'bottom' }).setLngLat(position).addTo(map)
      return { id, marker, el, label: name + ', ' + SEGMENT_LABEL[segment] }
    })

    function arrange() {
      const groups = groupPins(pins.map(({ id, marker }) => {
        const { x, y } = map.project(marker.getLngLat())
        return { id, x, y }
      }), selectedId)
      for (const { id, el, label } of pins) {
        const group = groups.find((g) => g.id === id)
        el.hidden = !group
        if (!group) continue
        const isCluster = group.count > 1 && id !== selectedId && map.getZoom() < 18
        if (isCluster) el.dataset.count = String(group.count)
        else delete el.dataset.count
        el.classList.add('is-visible')
        el.classList.toggle('is-selected', id === selectedId)
        el.setAttribute('aria-label', isCluster ? `Ampliar grupo de ${group.count} locais` : label)
        el.setAttribute('aria-pressed', String(id === selectedId))
      }
    }

    arrange()
    map.on('moveend', arrange)
    return () => {
      map.off('moveend', arrange)
      for (const { marker } of pins) marker.remove()
    }
  }, [map, visible, selectedId, reduced])

  return null
}
