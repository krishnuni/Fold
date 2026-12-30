import { area, inspect, support, clamp, type Mesh, type P } from './geometry.ts'
import { envelope, orientations, corners, tighten } from './envelope.ts'
import { makeBlank, clearFlat, type Blank } from './blank.ts'
import { fitCradle, installCradle } from './cradle.ts'
import { foldable } from './fold.ts'
export const stocks = ['Ivory board', 'Kraft board', 'Greyboard']
export type Settings = {
  cradle: boolean
  lift: number
  stock: number
  t: number
  gap: number
  tol: number
  score: number
  reinforce: number
  glue: boolean
  tabs: boolean
  sheet: [number, number]
  zone: number
  extra: number
  priority: number
}
export const initial: Settings = {
  cradle: false,
  lift: 10,
  stock: 0,
  t: 0.8,
  gap: 4,
  tol: 0.25,
  score: 0.45,
  reinforce: 1,
  glue: false,
  tabs: true,
  sheet: [500, 350],
  zone: -1,
  extra: 6,
  priority: 0,
}
export type Result = {
  blank: Blank
  clearance: number
  contact: number
  coverage: number
  efficiency: number
  waste: number
  folds: number
  complexity: number
  fit: number
  score: number
  rotated: boolean
  outline: P[]
  span: number
}
export function rank(c: Result, p: number) {
  const weights = [
    [0.26, 0.34, 0.23, 0.17],
    [0.65, 0.12, 0.12, 0.11],
    [0.11, 0.15, 0.61, 0.13],
    [0.15, 0.1, 0.08, 0.67],
  ][p]
  return (
    weights[0] * (1 - c.blank.area / (c.blank.area + area(c.outline) * 4)) +
    weights[1] * c.fit +
    weights[2] * c.coverage +
    (weights[3] * 24) / (c.complexity + 12)
  )
}
function fits(b: Blank, s: Settings) {
  const { w, h } = b.box,
    [x, y] = s.sheet
  return w <= x && h <= y ? 0 : h <= x && w <= y ? 1 : -1
}
export function solve(mesh: Mesh, s: Settings): Result[] {
  if (!s.glue && !s.tabs) throw Error('Allow locking tabs or glue to close the rails.')
  const { outline, contact } = inspect(mesh),
    height = mesh.size[2],
    baseArea = area(outline)
  const cradle = s.cradle ? fitCradle(mesh, outline, s) : undefined
  const lift = cradle?.lift ?? 0
  let packedOut = false
  const gap = s.gap + s.t / 2 + s.score + s.tol
  const raw: Result[] = []
  let near = Infinity,
    required = '',
    canFit = false
  const seen = new Set<string>()
  const minSide = Math.max(17, 12 + 5 * (s.t + s.tol))
  const candidates = []
  const refined = new Set<number>()
  for (const angles of orientations(outline)) {
    const lines = envelope(outline, angles, gap, s.zone, s.extra, minSide)
    if (!lines) continue
    candidates.push(lines)
    if (!refined.has(lines.length) && lines.length > 4) {
      refined.add(lines.length)
      candidates.push(tighten(lines, outline, minSide, gap, s.zone, s.extra))
    }
  }
  for (const lines of candidates) {
    const signature = lines
      .map((l) => l.n.map((x) => Math.round(x * 1e5)).join(','))
      .sort()
      .join('/')
    if (seen.has(signature)) continue
    seen.add(signature)
    const clearance = Math.min(...lines.map((l) => l.r - support(outline, l.n) - s.t / 2))
    const fit = baseArea / area(corners(lines))
    const local = lines.map((l) => {
      let h = 0
      const threshold = support(outline, l.n) - Math.max(4, Math.sqrt(baseArea) * 0.14)
      for (let i = 0; i < mesh.xyz.length; i += 3)
        if (mesh.xyz[i] * l.n[0] + mesh.xyz[i + 1] * l.n[1] >= threshold)
          h = Math.max(h, mesh.xyz[i + 2])
      return h
    })
    for (const section of [0, 1, 2]) {
      const d = Math.max(
        7,
        6 * s.t,
        Math.round((7 + s.reinforce * 3 + section * 2 + s.stock + s.t * 2) * 2) / 2,
      )
      const heights = local.map((h) =>
        Math.max(
          9,
          Math.round(
            2 *
              ((0.36 + 0.16 * section + 0.08 * s.reinforce) * height + 0.22 * h + s.score + s.t + lift),
          ) / 2,
        ),
      )
      for (const lock of [true, false]) {
        if (lock ? !s.tabs : !s.glue) continue
        const blank = makeBlank(lines, d, heights, s.t, s.tol, lock)
        if (!blank) continue
        const rotation = fits(blank, s)
        const { w, h } = blank.box
        if (rotation < 0) {
          if (w * h < near) {
            near = w * h
            required = Math.ceil(w) + ' × ' + Math.ceil(h)
          }
          continue
        }
        canFit = true
        if (cradle && !installCradle(blank, cradle, s)) {
          packedOut = true
          continue
        }
        const { rails, faces } = blank
        const coverage = clamp(
          rails.reduce((sum, r) => sum + r.run * Math.min(height, r.h - lift), 0) /
            (height * rails.reduce((sum, r) => sum + r.run + 4 * (s.t + s.tol + 0.35), 0)),
        )
        const folds = faces.filter((f) => f.hinge).length
        const complexity =
          folds + blank.holes.length * 1.6 + (cradle ? 8 : 0) + (lock ? 0 : rails.length * 3)
        const efficiency =
          rails.reduce((sum, r) => sum + r.run * Math.min(r.h - lift, height) * d, 0) / blank.area
        const result = {
          blank,
          coverage,
          efficiency,
          clearance,
          contact,
          fit,
          folds,
          complexity,
          waste: s.sheet[0] * s.sheet[1] - blank.area,
          rotated: !!(cradle ? fits(blank, s) : rotation),
          outline,
          score: 0,
          span: d,
        }
        result.score = rank(result, s.priority)
        raw.push(result)
      }
    }
  }
  if (!raw.length)
    throw Error(
      packedOut
        ? 'The cradle and tray need more space. Try more side clearance, a larger sheet or a flat floor.'
        : !canFit && required
          ? 'Sheet too small. Try ' + required + ' mm or larger, or reduce reinforcement.'
          : 'No workable rail layout. Check the object scale, thickness and clearances.',
    )
  const shortlist: Result[] = []
  const valid = new Map<Result, boolean>()
  function pick(order: Result[]) {
    for (const r of order) {
      if (shortlist.includes(r)) continue
      if (!valid.has(r)) valid.set(r, clearFlat(r.blank) && foldable(r.blank))
      if (valid.get(r)) {
        shortlist.push(r)
        break
      }
    }
  }
  pick([...raw].sort((a, b) => b.score - a.score))
  pick([...raw].sort((a, b) => a.blank.area - b.blank.area))
  pick([...raw].sort((a, b) => b.coverage - a.coverage || b.fit - a.fit))
  pick([...raw].sort((a, b) => a.complexity - b.complexity || b.fit - a.fit))
  if (!shortlist.length)
    throw Error('Folding or blank interference. Try a different orientation or thinner stock.')
  return shortlist
}
