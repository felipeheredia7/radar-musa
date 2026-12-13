import type { Geometry } from 'geojson'
import type { BBox } from '../providers/types'

/** Caixa envolvente de qualquer geometria GeoJSON. */
export function geometryBBox(geom: Geometry): BBox {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[]
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    } else if (Array.isArray(c)) c.forEach(walk)
  }
  const visit = (g: Geometry): void => {
    if (g.type === 'GeometryCollection') g.geometries.forEach(visit)
    else walk(g.coordinates)
  }
  visit(geom)
  return [minX, minY, maxX, maxY]
}
