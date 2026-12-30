import type { V } from '../engine/geometry.ts'
export function readModel(name: string, data: ArrayBuffer): Float32Array {
  if (data.byteLength > 16 * 1024 * 1024) throw Error('Keep the model below 16 MB.')
  if (!/\.(obj|stl)$/i.test(name)) throw Error('Choose an OBJ or STL file.')
  const obj = /\.obj$/i.test(name)
  const view = new DataView(data)
  const count = data.byteLength >= 84 ? view.getUint32(80, true) : 0
  if (!obj && count && 84 + 50 * count === data.byteLength) {
    if (count > 100000) throw Error('Simplify the model to 100,000 triangles or fewer.')
    const raw = new Float32Array(count * 9)
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 9; j++) raw[i * 9 + j] = view.getFloat32(96 + 50 * i + 4 * j, true)
    if (!raw.every(Number.isFinite)) throw Error('Invalid STL vertex.')
    return raw
  }
  const lines = new TextDecoder().decode(data).split(/\r?\n/),
    verts: V[] = [],
    xyz: number[] = []
  for (const line of lines) {
    const [kind, ...args] = line.split('#')[0].trim().split(/\s+/)
    if (kind === (obj ? 'v' : 'vertex')) {
      const v = args.slice(0, 3).map(Number) as V
      if (v.length !== 3 || !v.every(Number.isFinite)) throw Error('Invalid coordinates.')
      if (obj) verts.push(v)
      else xyz.push(...v)
    } else if (obj && kind === 'f') {
      if (args.length < 3 || args.length > 2048)
        throw Error('Triangulate the OBJ faces before importing.')
      const pts = args.map((t) => {
        const n = Number(t.split('/')[0]),
          v = verts[n < 0 ? verts.length + n : n - 1]
        if (!Number.isInteger(n) || !v) throw Error('Invalid OBJ face index.')
        return v
      })
      for (let i = 2; i < pts.length; i++) xyz.push(...pts[0], ...pts[i - 1], ...pts[i])
    }
    if (xyz.length > 900000 || verts.length > 300000)
      throw Error('Simplify the model to 100,000 triangles or fewer.')
  }
  if (!xyz.length || xyz.length % 9)
    throw Error('No complete triangles found. Re-export the solid as STL or OBJ.')
  return new Float32Array(xyz)
}
