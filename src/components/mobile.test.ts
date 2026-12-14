import { describe, expect, it } from 'vitest'
import { sheetStops, nearestStop, nextSnap } from './sheetGeometry'
import { groupPins } from '../map/groupPins'

describe('Painel inferior', () => {
  it.each([[320, 122, 108, 0], [568, 122, 136, 0], [844, 169, 136, 34], [932, 181, 146, 34]])(
    'respeita a navegação e a área segura em %i px de altura', (height, top, header, bottom) => {
      const [peek, middle, full] = sheetStops(height, top, header, bottom)
      expect(peek).toBe(header + bottom)
      expect(middle).toBeGreaterThanOrEqual(peek)
      expect(middle).toBeLessThanOrEqual(full)
      expect(full + top).toBe(height)
    },
  )

  it('evita um toque sem efeito quando o painel já ocupa a altura disponível', () => {
    expect(nextSnap([110, 240, 240], 1)).toBe(0)
    expect(nextSnap([110, 240, 240], 0)).toBe(2)
    expect(nextSnap([110, 250, 390], 1)).toBe(2)
  })

  it('projeta a velocidade de um gesto curto e respeita a posição de um gesto lento', () => {
    const stops = [140, 400, 660]
    expect(nearestStop(stops, 375, 0)).toBe(1)
    expect(nearestStop(stops, 375, -1)).toBe(0)
    expect(nearestStop(stops, 425, 1)).toBe(2)
    expect(nearestStop([130, 240, 240], 240, 0)).toBe(2)
  })
})

it('agrupa pinos próximos e conserva a seleção sem esconder o ponto distante', () => {
  const pins = [{ id: 'A', x: 10, y: 20 }, { id: 'B', x: 20, y: 50 }, { id: 'C', x: 180, y: 50 }]
  expect(groupPins(pins, 'B').map(({ id, count }) => [id, count])).toEqual([['B', 2], ['C', 1]])
  expect(groupPins([{ id: 'B', x: 0, y: 0 }, { id: 'A', x: 103, y: 60 }], 'B')).toHaveLength(1)
  expect(groupPins(pins.map((p) => ({ ...p, y: p.y * 2 })), null)).toHaveLength(3)
})
