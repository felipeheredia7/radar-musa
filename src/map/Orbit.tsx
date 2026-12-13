import { useId } from 'react'
import type { GlobeFrame } from './GlobeMap'

// Linha orbital incompleta: passa atrás da esfera e reaparece à frente (seção 3).
// A metade de trás é recortada pelo disco do globo; a da frente fica por cima.
export function Orbit({ frame }: { frame: GlobeFrame | null }) {
  const id = useId().replace(/:/g, '')
  if (!frame || frame.r <= 0) return null
  const { cx, cy, r } = frame
  const rx = r * 1.42
  const ry = r * 0.36
  const tilt = -14

  // Elipse dividida em duas metades; a de cima (atrás) e a de baixo (frente).
  const back = `M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx + rx} ${cy}`
  const front = `M ${cx + rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx - rx * 0.62} ${cy + ry * 0.79}`

  return (
    <svg className="orbit" aria-hidden="true" width="100%" height="100%">
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#E5B658" stopOpacity="0" />
          <stop offset="0.35" stopColor="#E5B658" stopOpacity="0.9" />
          <stop offset="0.7" stopColor="#FFE5AE" stopOpacity="1" />
          <stop offset="1" stopColor="#E5B658" stopOpacity="0.15" />
        </linearGradient>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse">
          <rect x={-10000} y={-10000} width={20000} height={20000} fill="white" />
          <circle cx={cx} cy={cy} r={r} fill="black" />
        </mask>
      </defs>
      <g transform={`rotate(${tilt} ${cx} ${cy})`} fill="none" strokeLinecap="round">
        <path d={back} stroke={`url(#g${id})`} strokeWidth={1.1} opacity={0.55} mask={`url(#m${id})`} />
        <path d={front} stroke={`url(#g${id})`} strokeWidth={1.6} className="orbit-front" />
      </g>
    </svg>
  )
}
