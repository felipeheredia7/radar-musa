export type Snap = 0 | 1 | 2

// O painel recolhido deixa à vista a alça e os produtos. O espaço da câmera
// não muda quando a ficha se expande sobre o mapa.
export function sheetStops(height: number, top: number, header: number, safeBottom: number) {
  const full = Math.max(0, height - top)
  const peek = Math.min(full, header + safeBottom)
  const middle = Math.min(full, Math.max(peek + 156, Math.round(height * 0.6)))
  return [peek, middle, full] as const
}

// Deitado, o celular pode ter só duas alturas distintas.
export function nextSnap(stops: readonly number[], current: Snap): Snap {
  if (current === 0) return stops[1] === stops[2] ? 2 : 1
  return stops[current] === stops[2] ? 0 : 2
}

export function nearestStop(stops: readonly number[], height: number, velocity: number): Snap {
  const projected = height + Math.max(-1.6, Math.min(velocity, 1.6)) * 140
  let best = 2
  for (const i of [1, 0]) {
    if (Math.abs(stops[i] - projected) < Math.abs(stops[best] - projected)) best = i
  }
  return best as Snap
}
