import type { Blank } from '../engine/blank.ts'
import type { P } from '../engine/geometry.ts'
import { xy } from '../engine/sections.ts'

// Orientation marks live on the pattern and the printable plan, never in
// the cutter layers. Place type between the slots and + beyond both.
export function ribMarks(b: Blank) {
  const c = b.cradle
  if (!c) return []
  return c.ribs.map((rib, i) => {
    const poly = b.faces[b.faces.length - c.ribs.length + i].poly
    const [x, y] = poly[0],
      rotated = poly[1][1] > y
    const along = (u: number, z: number): P =>
      rotated ? [x - z, y + u - rib.left] : [x + u - rib.left, y + z]
    const mid = (rib.slots[0] + rib.slots[1]) / 2
    return {
      id: rib.id,
      tag: along(mid, c.lift * 0.4),
      plus: along(rib.right - 1.55, c.lift * 0.4),
      line: [xy(rib, rib.left), xy(rib, rib.right)],
      station: xy(rib, mid),
    }
  })
}
