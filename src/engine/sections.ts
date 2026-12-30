import { clamp, type Mesh, type P, type V } from './geometry.ts'
import type { Settings } from './solve.ts'

// Local axes are axial u, transverse v and vertical z. Clip every triangle
// against both sides of the physical rib, including overhangs and backfaces.
function clip(poly: V[], bound: number, sign: number) {
  const out: V[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length]
    const ia = (a[1] - bound) * sign >= 0,
      ib = (b[1] - bound) * sign >= 0
    if (ia) out.push(a)
    if (ia !== ib) {
      const t = (bound - a[1]) / (b[1] - a[1])
      out.push([a[0] + t * (b[0] - a[0]), bound, a[2] + t * (b[2] - a[2])])
    }
  }
  return out
}
export type Section = {
  axis: 0 | 1
  at: number
  left: number
  right: number
  crown: P[]
  near: P[]
  touch: P[]
  rise: number
}
export const xy = (sec: Pick<Section, 'at' | 'axis'>, u: number): P =>
  sec.axis === 0 ? [u, sec.at] : [sec.at, u]
export function interpolate(points: P[], u: number) {
  let i = 1
  while (i < points.length - 1 && points[i][0] < u) i++
  const [x, y] = points[i - 1],
    [X, Y] = points[i]
  return y + clamp((u - x) / (X - x)) * (Y - y)
}
function merge(row: P[]): P[] {
  const out: P[] = []
  for (const [lo, hi] of row.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1)
    if (last && lo <= last[1] + 1e-7) last[1] = Math.max(hi, last[1])
    else out.push([lo, hi])
  }
  return out
}
export function section(
  mesh: Mesh,
  s: Settings,
  axis: 0 | 1,
  at: number,
  lift: number,
  outline: P[],
): Section | undefined {
  const { xyz, size } = mesh
  const half = s.t / 2,
    low = at - half,
    high = at + half
  const edges: number[] = []
  let min = Infinity,
    max = -Infinity
  for (let i = 0; i < xyz.length; i += 9) {
    const k = i + 1 - axis
    if (
      Math.min(xyz[k], xyz[k + 3], xyz[k + 6]) > high ||
      Math.max(xyz[k], xyz[k + 3], xyz[k + 6]) < low
    )
      continue
    const tri: V[] = []
    for (let p = i; p < i + 9; p += 3) tri.push([xyz[p + axis], xyz[p + 1 - axis], xyz[p + 2]])
    const band = clip(clip(tri, low, 1), high, -1)
    for (let j = 0; j < band.length; j++) {
      const a = band[j],
        b = band[(j + 1) % band.length]
      min = Math.min(min, a[0])
      max = Math.max(max, a[0])
      if (a[0] <= b[0]) edges.push(a[0], a[2], b[0], b[2])
      else edges.push(b[0], b[2], a[0], a[2])
    }
  }
  if (!edges.length) return
  // A rib can bridge a missing corner or recess inside the wall envelope.
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length],
      v = 1 - axis
    if (a[v] <= at === b[v] <= at) continue
    const x = a[axis] + ((b[axis] - a[axis]) * (at - a[v])) / (b[v] - a[v])
    min = Math.min(min, x)
    max = Math.max(max, x)
  }
  if (max - min < 20) return
  const trim = Math.max(1, half + s.tol)
  const left = Math.ceil((min + trim) * 10) / 10,
    right = Math.floor((max - trim) * 10) / 10
  const n = clamp(Math.floor((right - left) / Math.max(1.4, 1.6 * s.t)), 6, 100)
  const pitch = (right - left) / n
  const cap = lift + Math.min(0.5 * size[2], 1.6 * lift)
  const levels = Array<number>(n + 1).fill(cap)
  const u = (i: number) => left + i * pitch
  const clips: number[] = []
  const occupied = levels.map(() => false)
  // Along each clipped edge both cutter and surface are affine between
  // successive knots. Check each clipped endpoint and each knot crossing.
  for (let i = 0; i < edges.length; i += 4) {
    const a = edges[i],
      z = edges[i + 1],
      b = edges[i + 2],
      Z = edges[i + 3]
    if (a > right || b < left || Math.min(z, Z) + lift > cap + 0.5) continue
    const height = (x: number) =>
      lift + (b - a < 1e-10 ? Math.min(z, Z) : z + (Z - z) * clamp((x - a) / (b - a)))
    const start = clamp(Math.floor((a - left) / pitch), 0, n - 1),
      end = clamp(Math.floor((b - left) / pitch), 0, n - 1)
    for (let j = start; j <= end; j++) {
      const x = Math.max(a, u(j)),
        y = Math.min(b, u(j + 1))
      if (x > y + 1e-8) continue
      const h = height(x),
        H = height(y)
      if (x <= u(j) + 1e-9) levels[j] = Math.min(levels[j], h)
      if (y >= u(j + 1) - 1e-9) levels[j + 1] = Math.min(levels[j + 1], H)
      occupied[j] = occupied[j + 1] = true
      // Avoid unbounded allocations on dense, long overlapping triangles.
      if (clips.length >= 2500000)
        throw Error('Too many underside intersections. Simplify the mesh or use a flat floor.')
      clips.push(j, x, h, y, H)
    }
  }
  // Cross empty space with a low web instead of growing unsupported peaks.
  for (let j = 0; j <= n; j++) if (!occupied[j]) levels[j] = lift
  // Exclude the sensitive strip from bearing, including the board thickness.
  if (s.zone >= 0 && s.extra > 0) {
    const dir = s.zone % 2,
      sign = s.zone < 2 ? 1 : -1
    for (let j = 0; j < n; j++) {
      const furthest = dir === axis ? Math.max(sign * u(j), sign * u(j + 1)) : sign * at + half
      if (furthest >= size[dir] / 2 - s.extra) {
        const relief = lift - Math.min(lift * 0.18, Math.max(1, s.tol * 2))
        levels[j] = Math.min(levels[j], relief)
        levels[j + 1] = Math.min(levels[j + 1], relief)
      }
    }
  }
  function smooth() {
    for (let j = 1; j <= n; j++) levels[j] = Math.min(levels[j], levels[j - 1] + pitch * 1.35)
    for (let j = n - 1; j >= 0; j--) levels[j] = Math.min(levels[j], levels[j + 1] + pitch * 1.35)
  }
  smooth()
  const evalLine = (j: number, x: number) =>
    levels[j] + (levels[j + 1] - levels[j]) * clamp((x - u(j)) / pitch)
  // Lower both endpoints of a violating segment. Corrections never raise
  // an already safe point. Recheck the result after limiting the slope.
  const drop = levels.map(() => 0)
  for (let i = 0; i < clips.length; i += 5) {
    const j = clips[i]
    const excess = Math.max(
      0,
      evalLine(j, clips[i + 1]) - clips[i + 2],
      evalLine(j, clips[i + 3]) - clips[i + 4],
    )
    drop[j] = Math.max(drop[j], excess)
    drop[j + 1] = Math.max(drop[j + 1], excess)
  }
  for (let j = 0; j <= n; j++) levels[j] = Math.max(lift * 0.8, levels[j] - drop[j])
  smooth()
  const crown = levels.map((z, i): P => [u(i), z])
  const near: P[] = [],
    touch: P[] = []
  function record(list: P[], x: number, y: number, g: number, G: number, maxGap: number) {
    if (Math.min(g, G) > maxGap) return
    const c = x + ((y - x) * (maxGap - g)) / (G - g || 1)
    list.push([g <= maxGap ? x : c, G <= maxGap ? y : c])
  }
  for (let i = 0; i < clips.length; i += 5) {
    const j = clips[i],
      x = clips[i + 1],
      y = clips[i + 3]
    const g = clips[i + 2] - evalLine(j, x),
      G = clips[i + 4] - evalLine(j, y)
    if (Math.min(g, G) < -1e-6) return
    record(near, x, y, g, G, 0.5)
    record(touch, x, y, g, G, 1e-5)
  }
  const rise = Math.max(...levels) - Math.min(...levels)
  return { axis, at, left, right, crown, near: merge(near), touch: merge(touch), rise }
}
