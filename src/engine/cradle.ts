import { area, bounds, clamp, cross, dot, hull, len, sub, type Mesh, type P } from './geometry.ts'
import { interpolate, section, xy, type Section } from './sections.ts'
import type { Blank } from './blank.ts'
import type { Settings } from './solve.ts'

export type Rib = Section & {
  id: string
  slots: number[]
  // Local cut loop (horizontal coordinate, height above the tray).
  loop: P[]
  contact: number
}
export type Cradle = {
  lift: number
  slot: number
  depth: number
  ribs: Rib[]
  contact: number
  bearing: P[]
  centre: P
  margin: number
  area: number
  tried: number
}
export const jointWidth = (s: Settings) => s.t + 2 * s.tol
export const minLift = (s: Settings) => Math.max(7, Math.ceil(6 * s.t + 2 * s.tol))

// Geometric proxy only. A mass centre would require the material distribution.
function centroid(poly: P[]): P {
  let x = 0,
    y = 0,
    sum = 0
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length],
      q = cross(a, b)
    sum += q
    x += q * (a[0] + b[0])
    y += q * (a[1] + b[1])
  })
  return [x / (3 * sum), y / (3 * sum)]
}
function subtract(intervals: P[], cuts: P[]) {
  let keep = intervals
  for (const [x, y] of cuts)
    keep = keep.flatMap(([a, b]): P[] => {
      if (a > y || b < x) return [[a, b]]
      const out: P[] = []
      if (x > a) out.push([a, x])
      if (y < b) out.push([y, b])
      return out
    })
  return keep
}
function slotRib(
  sec: Section,
  index: number,
  coords: number[],
  s: Settings,
  lift: number,
): Rib | undefined {
  const { left, right, crown, axis } = sec
  const half = jointWidth(s) / 2
  const joints = coords.map((u): P => [u - half, u + half])
  const web = Math.max(3, 2 * s.t + s.tol)
  if (joints[0][0] - left < web || right - joints[1][1] < web || joints[1][0] - joints[0][1] < web * 2)
    return
  const z = lift / 2 + ((axis ? 1 : -1) * s.tol) / 2
  const top: P[] = [],
    bottom: P[] = [[left, 0]]
  // X ribs open down from the crown. The crossing Y ribs open up from
  // their sole, so the last two parts can descend without flexing a joint.
  if (axis === 1) {
    for (const [a, b] of joints) bottom.push([a, 0], [a, z], [b, z], [b, 0])
    top.push(...crown)
  } else {
    let i = 0
    for (const [a, b] of joints) {
      while (i < crown.length && crown[i][0] < a - 1e-4) top.push(crown[i++])
      top.push([a, interpolate(crown, a)], [a, z], [b, z], [b, interpolate(crown, b)])
      while (i < crown.length && crown[i][0] <= b + 1e-4) i++
    }
    top.push(...crown.slice(i))
  }
  bottom.push([right, 0])
  const loop = bottom.concat(top.reverse()).filter((p, i, ps) => {
    if (!i || i === ps.length - 1) return true
    return Math.abs(cross(sub(p, ps[i - 1]), sub(ps[i + 1], p))) > 1e-8
  })
  const gaps = axis ? [] : joints
  const near = subtract(sec.near, gaps),
    touch = subtract(sec.touch, gaps)
  const contact = near.reduce((sum, [a, b]) => sum + b - a, 0)
  return { ...sec, near, touch, contact, id: (axis ? 'Y' : 'X') + (index + 1), slots: coords, loop }
}

export function fitCradle(mesh: Mesh, outline: P[], s: Settings): Cradle {
  const lift = s.lift
  if (!Number.isFinite(lift) || lift < minLift(s) || lift > 40)
    throw Error('Set the cradle lift to ' + minLift(s) + '–40 mm for this board.')
  const centre = centroid(outline),
    target = area(outline),
    span = Math.min(...mesh.size.slice(0, 2))
  const sections = (axis: 0 | 1) => {
    const length = mesh.size[1 - axis],
      mid = centre[1 - axis]
    const side = (sign: number) =>
      [0.125, 0.215, 0.295].flatMap((f) => {
        const at = Math.round(10 * (mid + sign * f * length)) / 10
        const v = section(mesh, s, axis, at, lift, outline)
        return v && v.touch.length ? [v] : []
      })
    const sideCached = side(1)
    return side(-1).flatMap((a) => sideCached.map((b) => [a, b]))
  }
  let best: Cradle | undefined,
    score = -Infinity,
    tried = 0
  const xs = sections(0),
    ys = sections(1)
  for (const x of xs)
    for (const y of ys) {
      const pieces = [...x, ...y].map((sec, i) =>
        slotRib(
          sec,
          i % 2,
          (i < 2 ? y : x).map((v) => v.at),
          s,
          lift,
        ),
      )
      if (!pieces.every((r): r is Rib => !!r)) continue
      tried++
      const ribs = pieces
      const points = ribs.flatMap((r) => r.touch.flatMap(([a, b]) => [xy(r, a), xy(r, b)]))
      if (points.length < 3 || ribs.filter((r) => r.touch.length > 0).length < 3) continue
      const bearing = hull(points)
      if (bearing.length < 3) continue
      const margin = Math.min(
        ...bearing.map((p, i) => {
          const d = sub(bearing[(i + 1) % bearing.length], p)
          return cross(d, sub(centre, p)) / len(d)
        }),
      )
      if (!(margin > Math.max(1.5, span * 0.05))) continue
      const contact = ribs.reduce((sum, r) => sum + r.contact, 0)
      const stock = ribs.reduce((sum, r) => sum + area(r.loop), 0)
      const reach = ribs.reduce((sum, r) => sum + r.right - r.left, 0)
      const spread = area(bearing) / target,
        ratio = contact / reach
      const economy = stock / (2 * lift * (mesh.size[0] + mesh.size[1]))
      const value =
        0.44 * spread +
        0.3 * clamp((2 * margin) / span) +
        (s.priority === 2 ? 0.7 : 0.35) * ratio -
        (s.priority === 1 ? 0.8 : 0.12) * economy
      if (value > score) {
        best = {
          lift,
          slot: jointWidth(s),
          depth: lift / 2,
          centre,
          bearing,
          margin,
          ribs,
          contact,
          area: stock,
          tried,
        }
        score = value
      }
    }
  if (!best)
    throw Error(
      'No balanced cradle fits this underside. Rotate the object, reduce the sensitive region or use a flat floor.',
    )
  return { ...best, tried }
}

type Rect = { x: number; y: number; w: number; h: number }
const xmax = (r: Rect) => r.x + r.w,
  ymax = (r: Rect) => r.y + r.h
// Subtract obstacle boxes from a set of overlapping free rectangles.
// Keep maximal candidates only. This conservative nesting leaves some scrap.
function remove(free: Rect[], a: Rect, g: number) {
  const res: Rect[] = []
  const x = a.x - g,
    y = a.y - g,
    X = xmax(a) + g,
    Y = ymax(a) + g
  for (const r of free) {
    if (x >= xmax(r) || X <= r.x || y >= ymax(r) || Y <= r.y) {
      res.push(r)
      continue
    }
    if (r.x < x) res.push({ ...r, w: x - r.x })
    if (xmax(r) > X) res.push({ ...r, x: X, w: xmax(r) - X })
    if (r.y < y) res.push({ ...r, h: y - r.y })
    if (ymax(r) > Y) res.push({ ...r, y: Y, h: ymax(r) - Y })
  }
  return res.filter(
    (p, i) =>
      Math.min(p.w, p.h) > 3 &&
      !res.some(
        (q, j) =>
          i !== j &&
          p.x >= q.x &&
          p.y >= q.y &&
          xmax(p) <= xmax(q) &&
          ymax(p) <= ymax(q) &&
          (i > j || p.w < q.w || p.h < q.h),
      ),
  )
}

type Nest = { poly: P[]; box: Rect }
function pack(b: Blank, c: Cradle, s: Settings) {
  const spare = 1.2 + 2 * s.tol
  const parts = c.ribs
    .map((r, i) => ({ i, poly: r.loop, box: bounds(r.loop) }))
    .sort((a, b) => b.box.w - a.box.w)
  let best: Nest[] | undefined,
    cost = Infinity
  for (const [w, h] of [s.sheet, [s.sheet[1], s.sheet[0]]]) {
    if (b.box.w > w || b.box.h > h) continue
    let start = [{ x: b.box.x, y: b.box.y, w, h }]
    for (const f of b.faces) start = remove(start, bounds(f.poly), spare)
    for (const order of [parts, [...parts].reverse()]) {
      let free = start
      const result: Nest[] = []
      let W = b.box.w,
        H = b.box.h
      for (const item of order) {
        let choice: { box: Rect; turn: boolean } | undefined,
          price = Infinity
        for (const cell of free)
          for (const turn of [false, true]) {
            const r = {
              x: cell.x,
              y: cell.y,
              w: turn ? item.box.h : item.box.w,
              h: turn ? item.box.w : item.box.h,
            }
            if (r.w > cell.w || r.h > cell.h) continue
            const amount =
              Math.max(W, xmax(r) - b.box.x) * Math.max(H, ymax(r) - b.box.y) + 0.001 * (cell.w * cell.h)
            if (amount < price) {
              choice = { box: r, turn }
              price = amount
            }
          }
        if (!choice) break
        const { turn, box } = choice
        const poly = item.poly.map(([u, z]): P =>
          turn ? [box.x + box.w - z, box.y + u - item.box.x] : [box.x + u - item.box.x, box.y + z],
        )
        result[item.i] = { poly, box }
        W = Math.max(W, xmax(box) - b.box.x)
        H = Math.max(H, ymax(box) - b.box.y)
        free = remove(free, box, spare)
      }
      if (result.filter(Boolean).length === parts.length && W * H < cost) {
        cost = W * H
        best = result
      }
    }
  }
  return best
}
export function installCradle(b: Blank, c: Cradle, s: Settings) {
  // The cavity is convex. Endpoints plus a projected thickness allowance
  // bound the complete vertical insertion sweep against every inside wall.
  for (const rib of c.ribs)
    for (const r of b.rails) {
      const limit =
        r.base -
        (b.lock ? Math.hypot(r.d + b.t / 2, b.t + Math.min(6, r.d * 0.36)) : r.d + b.t / 2) -
        s.tol -
        0.3
      if (
        Math.max(dot(xy(rib, rib.left), r.n), dot(xy(rib, rib.right), r.n)) +
          (Math.abs(r.n[1 - rib.axis]) * b.t) / 2 >
        limit
      )
        return false
    }
  const nests = pack(b, c, s)
  if (!nests) return false
  b.cradle = c
  nests.forEach(({ poly }, i) => {
    b.faces.push({ id: c.ribs[i].id + ' · Rib', rail: -2 - i, part: 6, poly })
    poly.forEach((p, j) => b.cuts.push([p, poly[(j + 1) % poly.length]]))
  })
  b.area += c.area
  b.box = bounds(b.faces.flatMap((f) => f.poly))
  return true
}
