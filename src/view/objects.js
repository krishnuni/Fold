import * as T from '../vendor/three.js'
export const catalog = [
  'Studio camera',
  'Pebble speaker',
  'Angle bracket',
  'Cuboid',
  'Cylinder',
  'Ellipsoid',
]
function rounded(x, y, z, r) {
  const s = new T.Shape(),
    w = x / 2,
    h = y / 2
  r = Math.min(w, h, r)
  s.moveTo(-w + r, -h)
  s.lineTo(w - r, -h)
  s.absarc(w - r, -h + r, r, -Math.PI / 2, 0)
  s.lineTo(w, h - r)
  s.absarc(w - r, h - r, r, 0, Math.PI / 2)
  s.lineTo(-w + r, h)
  s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI)
  s.lineTo(-w, -h + r)
  s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5)
  const b = Math.min(0.7, z * 0.18, r * 0.24)
  return new T.ExtrudeGeometry(s, {
    depth: z - b * 2,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 5,
  }).translate(0, 0, -z / 2 + b)
}
function barrel(radius, h, rt = radius, n = 80) {
  return new T.CylinderGeometry(rt, radius, h, n).rotateX(Math.PI / 2)
}
function ink(text, size, color) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const g = c.getContext('2d')
  g.fillStyle = color
  g.font = '600 65px Arial'
  g.textAlign = 'center'
  g.fillText(text, 256, 72)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return new T.Mesh(
    new T.PlaneGeometry(size, (size * 96) / 512),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
}
export function makeObject(id, dims, raw) {
  const group = new T.Group(),
    geos = [],
    mats = new Map()
  function add(g, color, x = 0, y = 0, z = 0, roughness = 0.59, metalness = 0.08) {
    const key = color + ':' + roughness + ':' + metalness
    if (!mats.has(key))
      mats.set(key, new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide }))
    const part = new T.Mesh(g, mats.get(key))
    part.position.set(x, y, z)
    group.add(part)
    geos.push(part)
    return part
  }
  const red = 0xef4821,
    dark = 0x212226,
    black = 0x101116,
    grey = 0x414042,
    white = 0xf6f1df
  if (id === 0) {
    add(rounded(111, 65, 26, 6.5), red, 0, 0, 13, 0.47)
    add(rounded(109, 63, 1, 5.5), 0x282728, 0, 0, 0.5)
    add(rounded(111.15, 64.95, 0.52, 6.6), 0x94270e, 0, 0, 6)
    // Rubber thumb grip with moulded longitudinal ridges.
    add(rounded(16, 53, 7, 5), 0xcb3315, -44, -3, 27)
    for (let i = 0; i < 8; i++) add(rounded(0.78, 43, 0.95, 0.31), 0xf04a23, -49.6 + i * 1.6, -3, 30.6)
    const cx = 6,
      cy = -3
    function lens(r, z, h, c, rt = r, rough = 0.45, metal = 0.25) {
      return add(barrel(r, h, rt), c, cx, cy, z + h / 2, rough, metal)
    }
    lens(28, 26, 2, 0x9f260f, 27.5)
    lens(27.6, 28, 3, 0x222225, 27.6)
    lens(27.8, 31, 1.2, 0x797774, 27.75, 0.38, 0.55)
    lens(26, 32.2, 8, dark, 26)
    const ridge = new T.BoxGeometry(0.62, 1, 6.7)
    for (let j = 0; j < 128; j++) {
      const a = (2 * Math.PI * j) / 128
      add(ridge, 0x353537, cx + 26 * Math.cos(a), cy + 26 * Math.sin(a), 36.3).rotation.z = a
    }
    lens(26.4, 40.2, 1.4, 0x17171b, 25.7)
    lens(25.6, 41.6, 1.4, 0x363637, 24.6)
    lens(24.55, 43, 1.1, 0x222226, 24.1)
    lens(19.7, 44.1, 0.45, black)
    for (let j = 0; j < 5; j++)
      lens(18.6 - j * 0.96, 44.55 + j * 0.22, 0.22, j % 2 ? 0x17171b : 0x343437)
    lens(14, 45.65, 0.5, 0x080812)
    lens(12.5, 46.15, 0.35, 0x233342, 12.4, 0.16, 0.4)
    lens(10.9, 46.5, 0.2, 0x151626, 10.9, 0.18)
    lens(8.9, 46.7, 0.1, 0x070811)
    const glass = add(
      new T.SphereGeometry(12.3, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
      0x314677,
      cx,
      cy,
      46.82,
      0.22,
      0.55,
    )
    glass.scale.z = 0.16
    glass.material.transparent = true
    glass.material.opacity = 0.34
    const glint = add(new T.SphereGeometry(1.7, 20, 10), 0xa3b5d3, cx - 5.1, cy + 5.8, 48.43)
    glint.scale.set(1.5, 0.73, 0.08)
    glint.rotation.z = 0.61
    add(barrel(0.58, 0.3), white, cx, cy + 22, 44.17)
    for (let j = 0; j < 13; j++) {
      const a = Math.PI * 1.28 + j * 0.115
      add(
        new T.BoxGeometry(0.28, j % 3 === 0 ? 1.55 : 0.75, 0.14),
        0xc5c2b9,
        cx + 21.9 * Math.cos(a),
        cy + 21.9 * Math.sin(a),
        44.15,
      ).rotation.z = a + Math.PI / 2
    }
    add(rounded(19, 11, 1.45, 2.1), dark, 41, 19, 26.6)
    add(rounded(14, 7, 0.65, 1.4), 0x13151b, 41, 19, 27.5)
    add(rounded(10, 5, 0.4, 1), 0x283449, 41, 19, 27.96, 0.26)
    add(rounded(17, 8, 1.3, 1.3), 0xb73316, -23, 21, 26.6)
    add(rounded(15.6, 6.7, 0.85, 0.8), white, -23, 21, 27.26)
    for (let i = 0; i < 12; i++)
      add(new T.BoxGeometry(0.3, 6, 0.34), 0xbbb8aa, -29.6 + i * 1.19, 21, 27.65)
    add(barrel(2.6, 0.8), black, -26, 9, 26.5)
    add(barrel(1.8, 1), 0xffd5b4, -26, 9, 26.7)
    add(barrel(1.6, 0.5), 0x341a15, 41, 8, 26.7)
    for (const [x, r] of [
      [-39, 7.4],
      [34, 9],
      [-18, 4.5],
    ]) {
      const button = add(new T.CylinderGeometry(r, r, 3.6, 48), dark, x, 34, 15)
      add(new T.CylinderGeometry(r * 0.8, r * 0.8, 1.2, 48), x === -39 ? 0xb7b5b0 : grey, x, 36.2, 15)
    }
    if (typeof document !== 'undefined') {
      const type = ink('S / 35', 17, '#fff3d8')
      type.position.set(42, -21, 26.85)
      group.add(type)
    }
  } else if (id === 1) {
    const s = new T.Shape()
    s.moveTo(-58, -9)
    s.bezierCurveTo(-67, 27, -32, 49, 2, 38)
    s.bezierCurveTo(36, 28, 64, 7, 56, -16)
    s.bezierCurveTo(43, -49, -45, -48, -58, -9)
    add(
      new T.ExtrudeGeometry(s, {
        depth: 14,
        bevelThickness: 7,
        bevelSize: 6,
        bevelSegments: 8,
        curveSegments: 22,
      }),
      0x394563,
      0,
      0,
      7,
    )
    add(barrel(32, 3), 0x202331, -19, 4, 28)
    add(barrel(30, 1.5), 0x657193, -19, 4, 30)
    const port = barrel(1.05, 0.42, 1.05, 8)
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++)
        if (i * i + j * j <= 63) add(port, dark, -19 + i * 3.55, 4 + j * 3.55, 30.8)
    for (let i = 0; i < 3; i++) add(barrel(4, 2), i === 0 ? red : 0xa6abca, 29, -12 + i * 11, 28)
  } else if (id === 2) {
    const s = new T.Shape()
    s.moveTo(-56, -32)
    for (const [x, y] of [
      [56, -32],
      [56, -8],
      [-19, -8],
      [-19, 45],
      [-56, 45],
    ])
      s.lineTo(x, y)
    s.closePath()
    for (const [x, y] of [
      [40, -20],
      [-38, 28],
      [-38, -20],
    ]) {
      const hole = new T.Path()
      hole.absarc(x, y, 6, 0, Math.PI * 2, true)
      s.holes.push(hole)
    }
    add(
      new T.ExtrudeGeometry(s, { depth: 11, bevelSize: 1.3, bevelThickness: 1.3, bevelSegments: 4 }),
      0xe5ac25,
      0,
      0,
      1.3,
    )
    add(rounded(15, 25, 22, 3), 0x404446, -38, 4, 24)
    add(rounded(36, 15, 12, 2), 0x404446, 1, -20, 19)
  } else if (id === 6) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(raw, 3))
    g.computeVertexNormals()
    add(g, red)
    return { group, raw }
  } else {
    const [w, d, h] = dims
    if (id === 3) add(new T.BoxGeometry(w, d, h), red)
    if (id === 4) add(barrel(w / 2, h), red).scale.y = d / w
    if (id === 5) add(new T.SphereGeometry(1, 64, 40), red).scale.set(w / 2, d / 2, h / 2)
  }
  group.updateMatrixWorld(true)
  let count = 0
  for (const m of geos) count += m.geometry.index?.count ?? m.geometry.attributes.position.count
  const pts = new Float32Array(count * 3),
    p = new T.Vector3()
  let k = 0
  for (const m of geos) {
    const {
      index,
      attributes: { position },
    } = m.geometry
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(m.matrixWorld)
      pts[k++] = p.x
      pts[k++] = p.y
      pts[k++] = p.z
    }
  }
  return { group, raw: pts }
}
export function release(group) {
  const geos = new Set(),
    materials = new Set()
  group.traverse((o) => {
    if (o.geometry) geos.add(o.geometry)
    if (o.material) for (const m of [].concat(o.material)) materials.add(m)
  })
  for (const g of geos) g.dispose()
  for (const m of materials) {
    m.map?.dispose()
    m.bumpMap?.dispose()
    m.dispose()
  }
}
