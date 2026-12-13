import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
// No build, o MapLibre procura o worker ao lado do próprio arquivo, que o Vite não copia.
// Apontar para o arquivo emitido pelo Vite faz o mapa de fundo carregar no site publicado.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(mapWorkerUrl)
import { radarStyle } from './style'
import { useReducedMotion } from '../hooks/useReducedMotion'

export interface GlobeFrame {
  /** Centro e raio do globo na tela, em px. Alimenta a órbita desenhada por cima. */
  cx: number
  cy: number
  r: number
}

interface Props {
  /** Fração da largura reservada à esquerda para texto (desloca o centro útil). */
  leftInset: number
  /** Rotação lenta em repouso. Desligar antes de qualquer voo de câmera. */
  spinning: boolean
  onReady?: (map: MlMap) => void
  /** O servidor do mapa de fundo não respondeu: a cena continua com os dados locais. */
  onBaseMapDown?: () => void
  onFrame?: (frame: GlobeFrame) => void
  onWebGLMissing?: () => void
}

const RAD = Math.PI / 180

/**
 * Raio do globo na tela, medido: projeta o ponto a ~90° do centro (a borda da esfera)
 * e mede a distância até o centro. Não depende de como o MapLibre compensa a latitude.
 */
function measureGlobeRadius(map: MlMap): number {
  const c = map.getCenter()
  const lat0 = c.lat * RAD
  const d = 89.5 * RAD
  const lat2 = Math.asin(Math.sin(lat0) * Math.cos(d))
  const lng2 = c.lng * RAD + Math.atan2(Math.sin(d) * Math.cos(lat0), Math.cos(d) - Math.sin(lat0) * Math.sin(lat2))
  const edge = map.project([lng2 / RAD, lat2 / RAD])
  const mid = map.project(c)
  return Math.hypot(edge.x - mid.x, edge.y - mid.y)
}

const BRAZIL: [number, number] = [-53, -16]

export function GlobeMap({ leftInset, spinning, onReady, onFrame, onWebGLMissing, onBaseMapDown }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const reduced = useReducedMotion()
  const spin = useRef({ active: spinning && !reduced, touched: false, lastTs: 0 })

  useEffect(() => {
    const container = el.current
    if (!container) return
    if (!hasWebGL()) {
      onWebGLMissing?.()
      return
    }

    const map = new maplibregl.Map({
      container,
      style: radarStyle(),
      center: BRAZIL,
      zoom: 2,
      attributionControl: { compact: true },
      hash: import.meta.env.DEV ? 'map' : false, // em dev, #map=z/lat/lng facilita conferir o estilo
      maxPitch: 60,
      canvasContextAttributes: { antialias: true },
    })
    mapRef.current = map

    const fit = () => {
      // Só enquadra o globo; na vista da cidade a câmera é da sequência de chegada.
      if (map.getZoom() >= 4.5) return report()
      const w = container.clientWidth
      const h = container.clientHeight
      const mobile = w < 768
      const left = mobile ? 0 : Math.round(w * leftInset)
      const top = mobile ? (w < 420 ? 100 : 72) : 0 // abaixo da barra da marca (2 linhas em telas estreitas)
      const bottom = mobile ? Math.round(h * 0.48) : 0
      map.setPadding({ left, right: 0, top, bottom })
      // Diâmetro alvo: ~82% da altura no desktop; metade de cima no celular (seção 3).
      const targetR = mobile ? (Math.min(h - top - bottom, w) * 0.9) / 2 : (h * 0.82) / 2
      if (map.getZoom() < 4.5) {
        for (let i = 0; i < 2; i++) {
          const r = measureGlobeRadius(map)
          if (r > 0) map.setZoom(map.getZoom() + Math.log2(targetR / r))
        }
      }
      report()
    }

    const report = () => {
      if (!onFrame) return
      const { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding()
      const w = container.clientWidth
      const h = container.clientHeight
      onFrame({
        cx: left + (w - left - right) / 2,
        cy: top + (h - top - bottom) / 2,
        r: map.getZoom() < 4.5 ? measureGlobeRadius(map) : 0,
      })
    }

    // Balanço lento em torno do Brasil (±9°), para o país ficar sempre no lado iluminado.
    // Para na primeira interação e durante qualquer voo de câmera.
    let raf = 0
    let phaseT = 0
    const tick = (ts: number) => {
      const s = spin.current
      const dt = s.lastTs ? Math.min(ts - s.lastTs, 50) : 0
      s.lastTs = ts
      if (s.active && !map.isMoving() && map.getZoom() < 3.5) {
        phaseT += dt
        const c = map.getCenter()
        map.setCenter([BRAZIL[0] + 9 * Math.sin(phaseT / 9000), c.lat])
      }
      raf = requestAnimationFrame(tick)
    }
    const stopSpin = () => {
      spin.current.active = false
      spin.current.touched = true
    }
    map.on('mousedown', stopSpin)
    map.on('touchstart', stopSpin)
    map.on('wheel', stopSpin)

    // Pronto quando o estilo carrega. Se o servidor de mapas cair, a cena segue sem o fundo:
    // contornos do IBGE, bairros, marcadores e painéis são locais.
    let ready = false
    const start = () => {
      if (ready) return
      ready = true
      fit()
      onReady?.(map)
      raf = requestAnimationFrame(tick)
    }
    map.on('load', start)
    let baseDown = false
    map.on('error', (ev) => {
      const e = ev as unknown as { sourceId?: string }
      if (baseDown || (e.sourceId && e.sourceId !== 'openmaptiles' && e.sourceId !== 'omt')) return
      baseDown = true
      onBaseMapDown?.()
      if (map.style && (map.style as unknown as { _loaded?: boolean })._loaded) start()
      else map.once('style.load', start)
    })
    // Rede lenta: não segura a abertura além de 8 s.
    const slow = setTimeout(() => {
      if (!ready && map.style && (map.style as unknown as { _loaded?: boolean })._loaded) {
        onBaseMapDown?.()
        start()
      }
    }, 8000)
    map.on('move', report)

    const ro = new ResizeObserver(fit)
    ro.observe(container)
    window.addEventListener('radar:refit', fit)
    return () => {
      window.removeEventListener('radar:refit', fit)
      clearTimeout(slow)
      cancelAnimationFrame(raf)
      ro.disconnect()
      map.remove()
      mapRef.current = null
    }
    // Montagem única: a câmera é controlada por eventos depois disso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Voltar a girar (botão "Girar o globo" ou retorno ao globo) vale mesmo depois de arrastar o mapa.
    if (spinning) spin.current.touched = false
    spin.current.active = spinning && !reduced && !spin.current.touched
    spin.current.lastTs = 0
  }, [spinning, reduced])

  return <div ref={el} className="globe-map" aria-label="Mapa do Radar Musa" role="region" />
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
