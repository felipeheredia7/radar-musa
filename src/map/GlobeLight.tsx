import type { CSSProperties } from 'react'
import type { GlobeFrame } from './GlobeMap'

/**
 * Luz da esfera (seção 3): halo dourado atrás do globo e luz lateral quente por cima.
 * Substitui a atmosfera nativa do MapLibre, que é azul e não aceita cor.
 * O Brasil fica no lado iluminado: a luz vem da esquerda, onde está a pergunta.
 */
export function GlobeHalo({ frame }: { frame: GlobeFrame | null }) {
  if (!frame || frame.r <= 0) return null
  return <div className="globe-halo" style={vars(frame)} aria-hidden="true" />
}

export function GlobeShade({ frame }: { frame: GlobeFrame | null }) {
  if (!frame || frame.r <= 0) return null
  return <div className="globe-shade" style={vars(frame)} aria-hidden="true" />
}

const vars = ({ cx, cy, r }: GlobeFrame) =>
  ({ '--cx': `${cx}px`, '--cy': `${cy}px`, '--r': `${r}px` }) as CSSProperties
