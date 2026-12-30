export type P = [number, number]
export type V = [number, number, number]
export const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: P, b: P) => a[0] * b[1] - a[1] * b[0]
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
export const shift = (a: P, b: P, k: number): P => [a[0] + b[0] * k, a[1] + b[1] * k]
export const len = (a: P) => Math.hypot(...a)
export const area = (poly: P[]) =>
  Math.abs(poly.reduce((s, p, i) => s + cross(p, poly[(i + 1) % poly.length]), 0)) / 2
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const turn = (n: P): P => [-n[1], n[0]]
export function bounds(pts: P[]) {
  let x = Infinity,
    y = Infinity,
    X = -Infinity,
    Y = -Infinity
  for (const [a, b] of pts) {
    x = Math.min(x, a)
    X = Math.max(X, a)
    y = Math.min(y, b)
    Y = Math.max(Y, b)
  }
  return { x, y, w: X - x, h: Y - y }
}
export function hull(points: P[]): P[] {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  function half(row: P[]) {
    const stack: P[] = []
    for (const p of row) {
      while (stack.length > 1) {
        const a = stack[stack.length - 2],
          b = stack[stack.length - 1]
        if (cross(sub(b, a), sub(p, a)) > 1e-8) break
        stack.pop()
      }
      stack.push(p)
    }
    return stack.slice(0, -1)
  }
  return half(pts).concat(half(pts.reverse()))
}
export const support = (pts: P[], n: P) => pts.reduce((v, p) => Math.max(v, dot(n, p)), -Infinity)
export const overlap = (a: P[], b: P[]) =>
  [a, b].every((poly) =>
    poly.every((p, i) => {
      const n = turn(sub(p, poly[(i + 1) % poly.length])),
        m: P = [-n[0], -n[1]]
      return support(a, n) + support(b, m) > 1e-6 && support(a, m) + support(b, n) > 1e-6
    }),
  )
export type Mesh = { xyz: Float32Array; size: V; offset: V; angles: V; scale: number }
export function orient(raw: Float32Array, angles: V, scale = 1): Mesh {
  if (!raw.length || raw.length % 9 || raw.length > 900000)
    throw Error('Use a triangulated solid with up to 100,000 triangles.')
  const [a, b, c] = angles.map((n) => (n * Math.PI) / 180)
  const [sx, sy, sz] = [a, b, c].map(Math.sin),
    [cx, cy, cz] = [a, b, c].map(Math.cos)
  const min: V = [Infinity, Infinity, Infinity],
    max: V = [-Infinity, -Infinity, -Infinity]
  const xyz = new Float32Array(raw.length)
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i] * scale,
      y = raw[i + 1] * scale,
      z = raw[i + 2] * scale
    const f = cy * x + sy * (sx * y + cx * z),
      g = cx * y - sx * z
    xyz[i] = cz * f - sz * g
    xyz[i + 1] = sz * f + cz * g
    xyz[i + 2] = -sy * x + cy * (sx * y + cx * z)
    for (let k = 0; k < 3; k++) {
      const v = xyz[i + k]
      if (!Number.isFinite(v)) throw Error('Mesh contains non-finite coordinates.')
      min[k] = Math.min(min[k], v)
      max[k] = Math.max(max[k], v)
    }
  }
  const size = max.map((x, i) => x - min[i]) as V
  const offset: V = [-min[0] - size[0] / 2, -min[1] - size[1] / 2, -min[2]]
  for (let i = 0; i < xyz.length; i++) xyz[i] += offset[i % 3]
  return { xyz, size, offset, angles, scale }
}
export function inspect({ xyz, size }: Mesh) {
  if (Math.min(...size) < 1 || Math.max(...size) > 1200)
    throw Error('Check the scale. Each dimension must be 1–1,200 mm.')
  const pts: P[] = []
  let volume = false,
    normal: V | undefined
  const a = xyz.slice(0, 3)
  // Detect arbitrary coplanar meshes, including tilted sheets.
  let d: V | undefined
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i] - a[0],
      y = xyz[i + 1] - a[1],
      z = xyz[i + 2] - a[2]
    pts.push([xyz[i], xyz[i + 1]])
    if (volume) continue
    if (!d) {
      if (Math.hypot(x, y, z) > 0.001) d = [x, y, z]
      continue
    }
    if (!normal) {
      const n: V = [d[1] * z - d[2] * y, d[2] * x - d[0] * z, d[0] * y - d[1] * x]
      const l = Math.hypot(...n)
      if (l > 0.001) normal = n.map((v) => v / l) as V
    } else if (Math.abs(normal[0] * x + normal[1] * y + normal[2] * z) > 0.001) volume = true
  }
  const outline = hull(pts)
  if (!volume || area(outline) < 25) throw Error('Use a non-planar solid with a larger footprint.')
  // Sample the bottom 0.5 mm using a vertical ray per cell. Count each cell once.
  const grid = 48,
    cellX = size[0] / grid,
    cellY = size[1] / grid
  const bits = new Uint8Array(grid * grid)
  for (let i = 0; i < xyz.length; i += 9) {
    if (Math.min(xyz[i + 2], xyz[i + 5], xyz[i + 8]) > 0.5) continue
    const a = (xyz[i] + size[0] / 2) / cellX,
      b = (xyz[i + 1] + size[1] / 2) / cellY
    const c = (xyz[i + 3] + size[0] / 2) / cellX,
      d = (xyz[i + 4] + size[1] / 2) / cellY
    const e = (xyz[i + 6] + size[0] / 2) / cellX,
      f = (xyz[i + 7] + size[1] / 2) / cellY
    const den = (d - f) * (a - e) + (e - c) * (b - f)
    if (Math.abs(den) < 1e-9) continue
    for (let x = Math.max(0, Math.floor(Math.min(a, c, e))); x < Math.min(grid, Math.max(a, c, e)); x++)
      for (
        let y = Math.max(0, Math.floor(Math.min(b, d, f)));
        y < Math.min(grid, Math.max(b, d, f));
        y++
      ) {
        const k = x + y * grid
        if (bits[k]) continue
        const u = ((d - f) * (x + 0.5 - e) + (e - c) * (y + 0.5 - f)) / den,
          v = ((f - b) * (x + 0.5 - e) + (a - e) * (y + 0.5 - f)) / den
        if (
          u >= -1e-8 &&
          v >= -1e-8 &&
          u + v <= 1.00000001 &&
          u * xyz[i + 2] + v * xyz[i + 5] + (1 - u - v) * xyz[i + 8] <= 0.5
        )
          bits[k] = 1
      }
  }
  return {
    outline,
    contact: Math.min(1, (bits.reduce((a, b) => a + b, 0) * cellX * cellY) / area(outline)),
  }
}
