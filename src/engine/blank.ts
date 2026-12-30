import { type P, area, sub, dot, turn, shift, len, bounds, overlap } from './geometry.ts'
import { type Line, corners } from './envelope.ts'
export type Segment = [P, P]
export type Face = { id: string; rail: number; part: number; poly: P[]; hinge?: Segment }
export type Rail = {
  origin: P
  u: P
  n: P
  h: number
  d: number
  length: number
  run: number
  base: number
}
export type Blank = {
  cradle?: import('./cradle.ts').Cradle
  rails: Rail[]
  faces: Face[]
  holes: P[][]
  cuts: Segment[]
  box: ReturnType<typeof bounds>
  area: number
  t: number
  lock: boolean
}
export function makeBlank(
  lines: Line[],
  d: number,
  heights: number[],
  t: number,
  tol: number,
  lock: boolean,
): Blank | null {
  const base = corners(lines, d),
    inside = corners(lines)
  const faces: Face[] = [{ id: 'Floor', rail: -1, part: -1, poly: base }]
  const rails: Rail[] = [],
    holes: P[][] = [],
    cuts: Segment[] = []
  const relief = t + tol + 0.35
  for (let i = 0; i < base.length; i++) {
    const next = (i + 1) % base.length,
      origin = base[i],
      n = lines[i].n,
      u = turn(n),
      length = len(sub(base[next], origin)),
      h = heights[i]
    const start = dot(sub(inside[i], origin), u) + 2 * relief,
      end = dot(sub(inside[next], origin), u) - 2 * relief
    const run = end - start
    if (run < 10 || h < 4 * t || d < 5 * t) return null
    rails.push({ origin, u, n, h, d, length, run, base: lines[i].r + d })
    const p = (x: number, y: number) => shift(shift(origin, u, x), n, y)
    const add = (
      title: string,
      part: number,
      a: number,
      b: number,
      y: number,
      c: number,
      e: number,
      z: number,
      score = true,
    ) => {
      const poly = [p(a, y), p(b, y), p(e, z), p(c, z)]
      faces.push({
        id: String.fromCharCode(65 + i) + ' · ' + title,
        rail: i,
        part,
        poly,
        hinge: score ? [poly[0], poly[1]] : undefined,
      })
      cuts.push([poly[1], poly[2]], [poly[3], poly[0]])
    }
    const trim = relief * 0.72
    cuts.push([origin, p(trim, 0)], [p(length - trim, 0), base[next]])
    add('Wall', 0, trim, length - trim, 0, trim, length - trim, h)
    add('Bridge', 1, trim, length - trim, h, start, end, h + d)
    const low = h + d + h - t
    add('Return', 2, start, end, h + d, start, end, low)
    if (!lock) {
      const endY = low + d * 0.62
      add('Glue foot', 4, start, end, low, start + 1, end - 1, endY)
      cuts.push([p(start + 1, endY), p(end - 1, endY)])
      continue
    }
    // The furthest corner of a tongue describes a circle about the base score.
    // Bound its reach where it crosses the lower sheet before locking.
    const tongue = Math.min(6, d * 0.36),
      slotNear = d - t / 2 - tol,
      slotFar = Math.hypot(d + t / 2, t + tongue) + tol
    const count = run > 78 ? 2 : 1,
      width = Math.min(17, (run / count) * 0.54)
    let cursor = start
    for (let j = 0; j < count; j++) {
      const mid = start + (run * (j + 0.5)) / count,
        a = mid - width / 2,
        b = mid + width / 2
      const tip = low + 2 * t + tongue,
        score = low + 2 * t,
        bevel = Math.min(width / 5, 1.3)
      cuts.push([p(cursor, low), p(a, low)])
      add('Neck ' + (j + 1), 2, a, b, low, a, b, score, false)
      add('Tab ' + (j + 1), 3, a, b, score, a + bevel, b - bevel, tip)
      cuts.push([p(a + bevel, tip), p(b - bevel, tip)])
      cursor = b
      const s = tol + t * 0.25
      const hole = [p(a - s, -slotNear), p(b + s, -slotNear), p(b + s, -slotFar), p(a - s, -slotFar)]
      if (hole.some((q) => lines.some((l) => dot(q, l.n) > l.r + d - relief))) return null
      holes.push(hole)
      hole.forEach((q, k) => cuts.push([q, hole[(k + 1) % 4]]))
    }
    cuts.push([p(cursor, low), p(end, low)])
  }
  const box = bounds(faces.flatMap((f) => f.poly))
  const netArea = faces.reduce((s, f) => s + area(f.poly), 0) - holes.reduce((s, h) => s + area(h), 0)
  return { rails, faces, holes, cuts, box, area: netArea, t, lock }
}
export function clearFlat(blank: Blank) {
  for (const polygons of [blank.faces.map((f) => f.poly), blank.holes]) {
    for (let i = 0; i < polygons.length; i++)
      for (let j = 0; j < i; j++) if (overlap(polygons[i], polygons[j])) return false
  }
  return true
}
