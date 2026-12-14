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
  /** Fração da largura reservada à esquerda no desktop. */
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
  const resume = useRef<() => void>(() => {})
  const reduced = useReducedMotion()
  const spin = useRef({ active: spinning && !reduced, touched: false, lastTs: 0 })

  useEffect(() => {
    const container = el.current
    if (!container) return
    let map: MlMap
    try {
      map = new maplibregl.Map({
        container,
        style: radarStyle(),
        center: BRAZIL,
        zoom: 2,
        attributionControl: { compact: true },
        hash: import.meta.env.DEV ? 'map' : false, // em dev, #map=z/lat/lng facilita conferir o estilo
        maxPitch: 60,
        pixelRatio: Math.min(window.devicePixelRatio, 2),
        canvasContextAttributes: { antialias: !window.matchMedia('(pointer: coarse)').matches },
      })
    } catch {
      onWebGLMissing?.()
      return
    }
    const app = container.closest<HTMLElement>('.app')!
    let last: GlobeFrame | null = null

    const fit = () => {
      // Só enquadra o globo; na vista da cidade a câmera é da sequência de chegada.
      if (!app.classList.contains('phase-globe') || map.getZoom() >= 4.5 || app.querySelector('.is-editing')) return
      const w = container.clientWidth
      const h = container.clientHeight
      const mobile = w < 768
      const opening = app.querySelector<HTMLElement>('.opening')
      const top = mobile ? (app.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 64) : 0
      const bottom = mobile && opening ? Math.max(0, Math.min(h - top - 32, h - opening.offsetTop + 8)) : 0
      const left = mobile ? 0 : Math.round(w * leftInset)
      map.setPadding({ left, right: 0, top, bottom })
      const targetR = mobile ? Math.max(20, Math.min((h - top - bottom) * 0.45, w * 0.36)) : Math.min(h * 0.41, w * 0.26)
      if (map.getZoom() < 4.5) {
        for (let i = 0; i < 2; i++) {
          const r = measureGlobeRadius(map)
          if (r > 0) map.setZoom(map.getZoom() + Math.log2(targetR / r))
        }
      }
      report()
    }

    const report = () => {
      if (!onFrame || !app.classList.contains('phase-globe')) return
      const { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding()
      const w = container.clientWidth
      const h = container.clientHeight
      const cx = left + (w - left - right) / 2
      const cy = top + (h - top - bottom) / 2
      const r = map.getZoom() < 4.5 ? measureGlobeRadius(map) : 0
      if (last && last.cx === cx && last.cy === cy && Math.abs(last.r - r) < 0.25) return
      last = { cx, cy, r }
      onFrame(last)
    }

    // Balanço lento em torno do Brasil (±9°), para o país ficar sempre no lado iluminado.
    // Para na primeira interação e durante qualquer voo de câmera.
    let raf = 0
    let phaseT = 0
    const tick = (ts: number) => {
      const s = spin.current
      raf = 0
      if (!s.active || document.hidden || map.getZoom() >= 3.5) return
      if (s.lastTs && ts - s.lastTs < 32) {
        raf = requestAnimationFrame(tick)
        return
      }
      const dt = s.lastTs ? Math.min(ts - s.lastTs, 50) : 0
      s.lastTs = ts
      if (s.active && !map.isMoving() && map.getZoom() < 3.5) {
        phaseT += dt
        const c = map.getCenter()
        map.setCenter([BRAZIL[0] + 9 * Math.sin(phaseT / 9000), c.lat])
      }
      raf = requestAnimationFrame(tick)
    }
    const play = () => {
      if (ready && spin.current.active && !raf && !document.hidden) raf = requestAnimationFrame(tick)
    }
    resume.current = play
    document.addEventListener('visibilitychange', play)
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
      if (container.clientWidth < 768) {
        const credit = container.querySelector<HTMLDetailsElement>('.maplibregl-ctrl-attrib')
        if (credit) {
          credit.open = false
          credit.classList.remove('maplibregl-compact-show')
        }
      }
      fit()
      onReady?.(map)
      play()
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
    let observed: Element | null = null
    const refit = () => {
      const opening = app.querySelector('.opening')
      if (observed !== opening) {
        if (observed) ro.unobserve(observed)
        if (opening) ro.observe(opening)
        observed = opening
      }
      fit()
      play()
    }
    refit()
    window.addEventListener('radar:refit', refit)
    return () => {
      window.removeEventListener('radar:refit', refit)
      clearTimeout(slow)
      cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', play)
      resume.current = () => {}
      map.remove()
    }
    // Montagem única: a câmera é controlada por eventos depois disso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Voltar a girar (botão "Girar o globo" ou retorno ao globo) vale mesmo depois de arrastar o mapa.
    if (spinning) spin.current.touched = false
    spin.current.active = spinning && !reduced && !spin.current.touched
    spin.current.lastTs = 0
    resume.current()
  }, [spinning, reduced])

  return <div ref={el} className="globe-map" aria-label="Mapa do Radar Musa" role="region" />
}
