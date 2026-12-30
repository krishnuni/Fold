import { dot, sub, turn, cross, len, support, area, type P } from './geometry.ts'
export type Line = { n: P; r: number; extra: number }
function intersection(a: Line, b: Line): P {
  const det = cross(a.n, b.n)
  if (det < 1e-5) throw Error('Unbounded support polygon')
  return [(a.r * b.n[1] - a.n[1] * b.r) / det, (a.n[0] * b.r - a.r * b.n[0]) / det]
}
export const corners = (lines: Line[], offset = 0) => {
  const moved = lines.map((l) => ({ ...l, r: l.r + offset }))
  return moved.map((l, i) => intersection(moved.at(i - 1)!, l))
}
export function envelope(
  hull: P[],
  angles: number[],
  gap: number,
  zone: number,
  extra: number,
  minSide: number,
) {
  const direction =
    zone < 0 ? null : ([Math.cos((zone * Math.PI) / 2), Math.sin((zone * Math.PI) / 2)] as P)
  const lines = angles.map((theta) => {
    const n: P = [Math.cos(theta), Math.sin(theta)]
    const e = direction ? extra * Math.max(0, dot(direction, n)) : 0
    return { n, r: support(hull, n) + gap + e, extra: e }
  })
  // Enclosing support planes never move inward. Drop the cheapest short side.
  while (lines.length >= 3) {
    const p = corners(lines)
    let loss = Infinity,
      index = -1,
      valid = true
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length,
        delta = sub(p[j], p[i]),
        width = dot(delta, turn(lines[i].n))
      if (width >= minSide) continue
      valid = false
      const prev = lines.at(i - 1)!,
        next = lines[j]
      if (cross(prev.n, next.n) <= 0.01 || dot(prev.n, next.n) < -0.71) continue
      const cost = area([p[i], p[j], intersection(prev, next)])
      if (cost < loss) {
        loss = cost
        index = i
      }
    }
    if (valid) return lines
    if (index < 0) break
    lines.splice(index, 1)
  }
  return null
}
export function* orientations(hull: P[]) {
  const axes = [0]
  const edges = hull.map((p, i) => sub(hull[(i + 1) % hull.length], p)).sort((a, b) => len(b) - len(a))
  for (const [x, y] of edges.slice(0, 5)) {
    const a = Math.atan2(y, x) + Math.PI / 2
    if (!axes.some((t) => Math.abs(Math.sin(2 * (a - t))) < 0.035)) axes.push(a)
  }
  for (const count of [4, 6, 8, 10, 12]) {
    for (const angle of axes.slice(0, 3).concat(Math.PI / count)) {
      yield Array.from({ length: count }, (_, i) => angle + (i * 2 * Math.PI) / count)
    }
  }
}

// Coordinate descent on the support-line angles. Refine a small number
// of seeds without changing topology or moving any plane inside the payload.
export function tighten(
  seed: Line[],
  hull: P[],
  minSide: number,
  gap: number,
  zone: number,
  extra: number,
) {
  const angles = seed.map((l) => Math.atan2(l.n[1], l.n[0]))
  let best = seed,
    bestArea = area(corners(best))
  for (const step of [6, 3, 1.5, 0.75, 0.375]) {
    for (let i = 0; i < angles.length; i++) {
      const angle = angles[i]
      let chosen = angle
      for (const sign of [-1, 1]) {
        const a = angle + (sign * step * Math.PI) / 180,
          n: P = [Math.cos(a), Math.sin(a)]
        const prev = best.at(i - 1)!.n,
          next = best[(i + 1) % best.length].n
        if (
          Math.min(cross(prev, n), cross(n, next)) < 0.245 ||
          Math.min(dot(prev, n), dot(next, n)) < -0.7
        )
          continue
        const trial = angles.slice()
        trial[i] = a
        const lines = envelope(hull, trial, gap, zone, extra, minSide)
        if (lines?.length !== angles.length) continue
        const value = area(corners(lines))
        if (value < bestArea - 1e-6) {
          bestArea = value
          best = lines
          chosen = a
        }
      }
      angles[i] = chosen
    }
  }
  return best
}
