/** Agrupa só os pinos que disputam a mesma área de toque, em pixels CSS.
 * A ordem é estável e o parceiro selecionado tem prioridade. */
export function groupPins(pins: { id: string; x: number; y: number }[], selected: string | null) {
  const groups: { id: string; x: number; y: number; count: number }[] = []
  const ordered = [...pins].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
  for (const pin of ordered) {
    const match = groups.find((g) => {
      const dx = Math.abs(pin.x - g.x)
      const dy = pin.y - g.y
      // A legenda da seleção ocupa até 220 px logo abaixo do pino.
      return (dx < 46 && Math.abs(dy) < 46) || (g.id === selected && dx < 134 && dy >= 0 && dy < 76)
    })
    if (match) match.count++
    else groups.push({ ...pin, count: 1 })
  }
  return groups
}
