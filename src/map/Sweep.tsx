import { useEffect, useId, type CSSProperties } from 'react'
import type { GlobeFrame } from './GlobeMap'
import { motion as tokens } from '../theme/tokens'

/**
 * Varredura do ponteiro dourado (seção 3), inspirada no velocímetro da marca.
 * Um arco de 240° em volta do globo se acende em 650 ms e termina apontando para a cidade.
 */
interface Props {
  frame: GlobeFrame
  /** Posição da cidade na tela. */
  target: { x: number; y: number }
  onDone: () => void
}

const SPAN = 240 // graus percorridos pelo ponteiro
const deg = (a: number) => (a * Math.PI) / 180

export function Sweep({ frame, target, onDone }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { cx, cy, r } = frame
  const R = r * 1.085
  const end = (Math.atan2(target.y - cy, target.x - cx) * 180) / Math.PI
  const start = end - SPAN
  const pt = (a: number, rad = R) => [cx + rad * Math.cos(deg(a)), cy + rad * Math.sin(deg(a))] as const
  const [sx, sy] = pt(start)
  const [ex, ey] = pt(end)
  const arc = `M ${sx} ${sy} A ${R} ${R} 0 1 1 ${ex} ${ey}`

  // Marcas do mostrador a cada 10°, com as de 30° maiores.
  const ticks = Array.from({ length: SPAN / 10 + 1 }, (_, i) => {
    const a = start + i * 10
    const major = i % 3 === 0
    const [x1, y1] = pt(a, R + 6)
    const [x2, y2] = pt(a, R + (major ? 18 : 12))
    return { x1, y1, x2, y2, major, delay: (i / (SPAN / 10)) * tokens.sweepMs }
  })

  useEffect(() => {
    const t = setTimeout(onDone, tokens.sweepMs + 250) // um instante com o ponteiro sobre a cidade
    return () => clearTimeout(t)
  }, [onDone])

  const len = deg(SPAN) * R
  return (
    <svg className="sweep" aria-hidden="true" width="100%" height="100%">
      <defs>
        <linearGradient id={`sw${id}`} gradientUnits="userSpaceOnUse" x1={sx} y1={sy} x2={ex} y2={ey}>
          <stop offset="0" stopColor="#E5B658" stopOpacity="0" />
          <stop offset="0.75" stopColor="#E5B658" stopOpacity="0.85" />
          <stop offset="1" stopColor="#FFE5AE" />
        </linearGradient>
      </defs>
      <g className="sweep__ticks">
        {ticks.map((t, i) => (
          <line
            key={i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            className={t.major ? 'major' : undefined}
            style={{ animationDelay: `${t.delay}ms` }}
          />
        ))}
      </g>
      <path
        d={arc}
        fill="none"
        stroke={`url(#sw${id})`}
        strokeWidth={2.2}
        strokeLinecap="round"
        className="sweep__arc"
        style={{ '--len': len, strokeDasharray: len, strokeDashoffset: len } as CSSProperties}
      />
      <circle r={4.5} className="sweep__head" style={{ offsetPath: `path('${arc}')` }} />
      {/* Ponteiro: do fim do arco até a cidade, aceso ao fim da varredura. */}
      <line x1={ex} y1={ey} x2={target.x} y2={target.y} className="sweep__needle" />
      <circle cx={target.x} cy={target.y} r={5} className="sweep__pin" />
      <circle cx={target.x} cy={target.y} r={5} className="sweep__pulse" />
    </svg>
  )
}
