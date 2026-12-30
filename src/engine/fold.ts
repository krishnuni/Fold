import { type V, type P, clamp, dot, sub, overlap } from './geometry.ts'
import { makeGuide, type GuidePose } from './guide.ts'
import type { Blank, Rail } from './blank.ts'
export function frame(r: Rail, t: number, lock: boolean, time: number, joints?: number[]) {
  const q = (i: number) => (Math.PI / 2) * (joints ? joints[i] : clamp(time * 4 - i))
  const a = q(lock ? 2 : 3),
    b = a + q(lock ? 1 : 2),
    c = b + q(lock ? 0 : 1),
    e = c + (lock ? -q(3) : q(0))
  const lengths = [r.h, r.d, r.h + (lock ? t : -t)]
  const frames = [a, b, c, e].map((theta) => ({
    x: 0,
    z: 0,
    s: 0,
    dx: Math.cos(theta),
    dz: Math.sin(theta),
  }))
  lengths.forEach((l, i) => {
    const f = frames[i],
      g = frames[i + 1]
    g.x = f.x + l * f.dx
    g.z = f.z + l * f.dz
    g.s = f.s + l
  })
  return frames
}
export type Motion = number | (Pick<GuidePose, 'angles'> & { flat?: boolean })

// One global time drives the overview. In the guide, use one independent
// angle per crease. Each terminal tab can rotate without its siblings.
export function panelFrames(b: Blank, time: Motion) {
  const guided = typeof time !== 'number'
  const joints = b.rails.map(() => [0, 0, 0, 0])
  if (guided)
    b.faces.forEach((f, i) => {
      if (!f.hinge || f.part === 3) return
      const k = (b.lock ? [2, 1, 0] : [3, 2, 1, 0, 0])[f.part]
      joints[f.rail][k] = time.angles[i] || 0
    })
  const chains = b.rails.map((r, i) =>
    frame(r, b.t, b.lock, guided ? 0 : time, guided ? joints[i] : undefined),
  )
  return b.faces.map((f, i) => {
    if (f.rail < 0) return chains[0][0]
    const chain = chains[f.rail]
    if (!guided || f.part !== 3) return chain[Math.min(f.part, 3)]
    const theta = Math.atan2(chain[2].dz, chain[2].dx) - (Math.PI / 2) * (time.angles[i] || 0)
    return { ...chain[3], dx: Math.cos(theta), dz: Math.sin(theta) }
  })
}
export function pose(b: Blank, time: Motion, frames = panelFrames(b, time)): V[][] {
  return b.faces.map(({ rail, poly }, i) =>
    rail < -1 && (typeof time === 'number' ? time !== 0 : !time.flat)
      ? ribPose(b, rail, time)
      : poly.map((p): V => {
          if (rail < 0) return [p[0], p[1], 0]
          const { origin, n } = b.rails[rail],
            f = frames[i]
          const s = dot(sub(p, origin), n),
            offset = f.x + (s - f.s) * f.dx - s
          return [p[0] + offset * n[0], p[1] + offset * n[1], f.z + (s - f.s) * f.dz]
        }),
  )
}
// Parts are first cut and set aside. Each is presented upright above
// its intended station, then moved down through the open top.
export function ribTravel(b: Blank) {
  return (
    Math.max(
      ...b.rails.map((a) => a.h),
      ...b.cradle!.ribs.map((v) => Math.max(...v.crown.map((p) => p[1]))),
    ) + 7
  )
}
export function ribPose(b: Blank, rail: number, time: Motion): V[] {
  const id = -2 - rail,
    r = b.cradle!.ribs[id]
  const face = b.faces.length - b.cradle!.ribs.length + id
  const rise = typeof time === 'number' ? 0 : 1 - (time.angles[face] ?? 0)
  const z0 = b.t / 2 + rise * ribTravel(b)
  return r.loop.map(([u, z]): V => (r.axis ? [r.at, u, z + z0] : [u, r.at, z + z0]))
}
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const product = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scalar = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
// Clip a segment crossing a panel plane against that convex panel's edges.
// Touches at a boundary or shared crease are allowed.
function pierces(a: V[], b: V[]) {
  const normal = product(minus(b[1], b[0]), minus(b[2], b[1]))
  for (let i = 0; i < a.length; i++) {
    const p = a[i],
      q = a[(i + 1) % a.length],
      dp = scalar(minus(p, b[0]), normal),
      dq = scalar(minus(q, b[0]), normal)
    if (dp * dq >= -1e-8) continue
    const x = p.map((v, k) => v + ((q[k] - v) * dp) / (dp - dq)) as V
    if (b.every((v, k) => scalar(product(minus(b[(k + 1) % b.length], v), minus(x, v)), normal) > 1e-5))
      return true
  }
  return false
}
export function clash(b: Blank, time: Motion) {
  const polys = pose(b, time)
  const ext = polys.map((p) =>
    [0, 1, 2].map((k) => {
      const v = p.map((x) => x[k])
      return [Math.min(...v), Math.max(...v)]
    }),
  )
  for (let i = 1; i < polys.length; i++) {
    const f = b.faces[i]
    // Loose ribs are installed after the rails. Their axial clearance
    // and joint bounds are checked in cradle.ts.
    if (f.part === 6) continue
    if (f.part !== 3 && !f.id.includes('Neck') && polys[i].some((p) => p[2] < -1e-5))
      return 'Floor crossing'
    for (let j = 1; j < i; j++) {
      if (f.rail === b.faces[j].rail) continue
      if (ext[i].some(([l, h], k) => l > ext[j][k][1] || h < ext[j][k][0])) continue
      if (pierces(polys[i], polys[j]) || pierces(polys[j], polys[i])) return f.id + ' / ' + b.faces[j].id
    }
  }
  return ''
}
export function foldable(b: Blank) {
  if (!tabsFit(b)) return false
  const tips = pose(b, 1)
    .filter((_, i) => b.faces[i].part === 3)
    .map((poly) => poly.map(([x, y]): P => [x, y]))
  if (tips.some((p, i) => tips.slice(0, i).some((q) => overlap(p, q)))) return false
  for (let i = 1; i <= 24; i++) if (clash(b, i / 24)) return false
  // The simultaneous overview and the manufacturing order sweep different
  // volumes. Test the same individual joints the guide will actually play.
  const angles: number[] = []
  for (const { face } of makeGuide(b).steps) {
    if (face < 0 || !b.faces[face].hinge) continue
    for (let k = 1; k <= 5; k++) {
      angles[face] = k / 5
      if (clash(b, { angles })) return false
    }
  }
  return true
}

// For this folding order the unbent tongue rotates as part of the return.
// Test its swept strip against its own slot, then compare the bent tips
// in the common plane below the floor.
export function tabsFit(b: Blank) {
  const tabs = b.faces.filter((f) => f.part === 3)
  if (tabs.length !== b.holes.length) return false
  return tabs.every((tab, i) => {
    const r = b.rails[tab.rail],
      hole = b.holes[i]
    const coords = (p: P) => dot(sub(p, r.origin), r.u)
    const depth = (p: P) => -dot(sub(p, r.origin), r.n)
    const length = dot(sub(tab.poly[3], tab.poly[0]), r.n)
    const near = r.d - b.t / 2,
      far = Math.hypot(r.d + b.t / 2, b.t + length)
    return (
      coords(hole[0]) <= coords(tab.poly[0]) &&
      coords(hole[1]) >= coords(tab.poly[1]) &&
      depth(hole[0]) <= near &&
      depth(hole[2]) >= far &&
      depth(hole[2]) < r.d + length
    )
  })
}
