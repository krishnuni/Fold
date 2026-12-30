import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  type P,
  type V,
  area,
  dot,
  hull,
  inspect,
  orient,
  overlap,
  support,
} from '../src/engine/geometry.ts'
import { corners, envelope, tighten } from '../src/engine/envelope.ts'
import { solve, initial } from '../src/engine/solve.ts'
import { clash, foldable, pose, tabsFit } from '../src/engine/fold.ts'
import { clearFlat } from '../src/engine/blank.ts'
import { readModel } from '../src/io/mesh.ts'
import { drawing, contours, toSvg, toPdf } from '../src/io/export.ts'
const raw = readModel('wedge.obj', new Uint8Array(readFileSync('examples/wedge.obj')).buffer)
const mesh = orient(raw, [0, 0, 0])
const close = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, a + ' differs from ' + b)
const d3 = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const list = solve(mesh, initial)
test('convex hull ignores interior, duplicate and collinear vertices', () => {
  const p: P[] = [
    [0, 0],
    [4, 0],
    [1, 1],
    [4, 3],
    [4, 2],
    [0, 3],
    [0, 0],
  ]
  assert.equal(hull(p).length, 4)
  assert.equal(area(hull(p)), 12)
  const h = hull(p)
  assert(
    !overlap(
      h,
      h.map(([x, y]) => [x + 4, y]),
    ),
  )
  assert(
    overlap(
      h,
      h.map(([x, y]) => [x + 3.99, y]),
    ),
  )
})
test('OBJ load, scale and Z-up orientation preserve the chamfer', () => {
  assert.deepEqual(mesh.size, [54, 34, 17])
  close(area(inspect(mesh).outline), 54 * 34 - (21 * 21) / 2)
  close(inspect(mesh).contact, 1, 0.02)
  const m = orient(raw, [0, 0, 90], 2)
  close(m.size[0], 68)
  close(m.size[1], 108)
  close(m.size[2], 34)
  assert.equal(list[0].blank.rails.length, 5)
})
test('STL binary (including solid header), ASCII and negative OBJ indices agree', () => {
  const text = (t: string) => new TextEncoder().encode(t).buffer
  const a = readModel('a.stl', text('solid a\nvertex 0 0 0\n vertex 2 0 0\nvertex 0 1 0\nendsolid a'))
  const b = new ArrayBuffer(134),
    d = new DataView(b)
  new Uint8Array(b).set(new TextEncoder().encode('solid'))
  d.setUint32(80, 1, true)
  a.forEach((x, i) => d.setFloat32(96 + i * 4, x, true))
  assert.deepEqual(readModel('a.STL', b), a)
  assert.deepEqual(readModel('a.obj', text('v 0 0 0\nv 2 0 0\nv 0 1 0\nf -3/3 -2/1 -1/2')), a)
})
test('invalid data, sheet, scale, planar mesh and missing joins fail closed', () => {
  assert.throws(() => readModel('a.obj', new TextEncoder().encode('f 0 1 2').buffer))
  assert.throws(() => readModel('a.stl', new ArrayBuffer(0)))
  assert.throws(() => inspect(orient(new Float32Array([0, 1, 2, 1, 2, 3, 5, 5, 5]), [0, 0, 0])))
  assert.throws(() => solve(mesh, { ...initial, sheet: [30, 30] }), /small/)
  assert.throws(() => solve(mesh, { ...initial, tabs: false }), /Allow/)
  assert.throws(() => solve(orient(raw, [0, 0, 0], 100), initial), /scale/)
  assert.throws(() =>
    orient(
      raw.map(() => Infinity),
      [0, 0, 0],
    ),
  )
})
test('angle refinement cannot increase envelope area', () => {
  const { outline } = inspect(mesh)
  const lines = envelope(
    outline,
    Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3),
    5,
    -1,
    0,
    12,
  )!
  const improved = tighten(lines, outline, 12, 5, -1, 0)
  assert(area(corners(improved)) < area(corners(lines)) - 0.001)
  improved.forEach((l) => close(l.r - support(outline, l.n), 5))
})
test('search is deterministic and priorities affect the chosen structure', () => {
  assert.deepEqual(list, solve(mesh, initial))
  const lean = solve(mesh, { ...initial, priority: 1 })[0],
    tall = solve(mesh, { ...initial, priority: 2 })[0]
  assert(lean.blank.area < tall.blank.area)
  assert(tall.coverage > lean.coverage)
})
test('clearance protects the projected mesh including directional allowances', () => {
  for (const r of solve(mesh, { ...initial, zone: 0, extra: 11 })) {
    for (const rail of r.blank.rails) {
      const dist = rail.base - rail.d - initial.t / 2 - support(r.outline, rail.n)
      assert(dist >= initial.gap + initial.score + initial.tol + 11 * Math.max(rail.n[0], 0) - 1e-6)
    }
  }
})
for (const tabs of [true, false]) {
  const r = solve(mesh, { ...initial, tabs, glue: !tabs })[0],
    b = r.blank
  test((tabs ? 'lock' : 'glue') + ' · rigid lengths, hinge coincidence and flat recovery', () => {
    const flat = pose(b, 0)
    for (let k = 0; k <= 40; k++) {
      const p = pose(b, k / 40)
      b.faces.forEach((f, i) => {
        const parent = f.part === 0 ? 0 : i - 1
        for (let j = 0; j < f.poly.length; j++) {
          close(d3(flat[i][j], [...f.poly[j], 0]), 0)
          close(d3(p[i][j], p[i][0]), d3(flat[i][j], flat[i][0]))
        }
        if (i === 0) return
        // Every hinge end lies on an edge of its actual parent, even for split tabs.
        const base =
          f.part === 2 && !f.hinge
            ? b.faces.findIndex((o) => o.rail === f.rail && o.hinge && o.part === 2)
            : parent
        for (const q of p[i].slice(0, 2)) {
          const row = p[base]
          assert(
            row.some((a, j) => {
              const c = row[(j + 1) % row.length]
              return Math.abs(d3(a, c) - d3(a, q) - d3(q, c)) < 1e-5
            }),
          )
        }
      })
      assert.equal(clash(b, k / 40), '')
    }
    assert(foldable(b))
    assert(clearFlat(b))
    pose(b, 1).forEach((face, i) => {
      const f = b.faces[i]
      if (f.part === 3 || f.part === 4) for (const p of face) close(p[2], tabs ? -b.t : b.t)
      if (f.part === 1) for (const p of face) close(p[2], b.rails[f.rail].h)
    })
  })
  test(
    (tabs ? 'lock' : 'glue') + ' · cutter contours close, agree in area and match exported dimensions',
    () => {
      const { w, h, cut, valley, mountain } = drawing(r)
      const loops = contours(cut)
      assert.equal(loops.length, 1 + b.holes.length)
      close(area(loops.at(-1)!) - loops.slice(0, -1).reduce((s, h) => s + area(h), 0), b.area, 0.08)
      assert.equal(valley.length + mountain.length, r.folds)
      assert.equal(mountain.length, b.holes.length)
      const svg = toSvg(r)
      assert(svg.includes('width="' + w + 'mm" height="' + h + 'mm"'))
      close(w, b.box.w, 0.0001)
      close(h, b.box.h, 0.0001)
      assert.throws(() => contours(cut.slice(1)))
      const pdf = toPdf(r, initial, false)
      const [pw, ph] = Array.from(pdf.matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g))[1]
        .slice(1)
        .map((x) => (+x * 25.4) / 72)
      close(pw, Math.max(160, w + 24), 0.001)
      close(ph, h + 34, 0.001)
      const segments = Array.from(
        pdf
          .split('W n\n')
          .at(-1)!
          .matchAll(/([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l S/g),
      )
      ;[...cut, ...valley, ...mountain].forEach(([a, c], i) => {
        const v = segments[i].slice(1).map((x) => (+x * 25.4) / 72)
        close(Math.hypot(v[0] - v[2], v[1] - v[3]), Math.hypot(a[0] - c[0], a[1] - c[1]), 0.001)
      })
      close(((+segments.at(-7)![3] - +segments.at(-7)![1]) * 25.4) / 72, 50, 0.001)
    },
  )
}
test('slot bound rejects undersized apertures, folded tips stay under the floor', () => {
  const b = structuredClone(list[0].blank)
  assert(tabsFit(b))
  b.holes[0][2] = b.holes[0][1]
  assert(!tabsFit(b))
  assert(!foldable(b))
})
test('every tip crossing the mid-plane is inside its slot throughout the lifting sweep', () => {
  const b = list[0].blank
  for (let i = 0; i < 240; i++) {
    const p = pose(b, 0.5 + (0.25 * i) / 240)
    let slot = 0
    b.faces.forEach((f, j) => {
      if (f.part !== 3) return
      const hole = b.holes[slot++],
        r = b.rails[f.rail]
      for (const a of p[j])
        if (Math.abs(a[2]) <= b.t / 2) {
          for (const axis of [r.n, r.u]) {
            const v = dot([a[0], a[1]], axis)
            assert(v <= support(hole, axis) + 1e-5 && v >= -support(hole, [-axis[0], -axis[1]]) - 1e-5)
          }
        }
    })
  }
})
test('rotated and scaled objects preserve material accounting and avoid overlap', () => {
  for (const a of [0, 13, 37, 63, 85, 90, 180, 272]) {
    const m = orient(raw, [9, 5, a], 1.6)
    for (const r of solve(m, { ...initial, t: 1.3, glue: true })) {
      assert(clearFlat(r.blank))
      assert(foldable(r.blank))
      close(r.blank.area + r.waste, 175000)
      const { w, h } = r.blank.box
      assert(r.rotated ? h <= 500 && w <= 350 : w <= 500 && h <= 350)
      assert(r.clearance >= initial.gap)
    }
  }
})
test('all six built-in meshes go through the solver and export closed contours', async () => {
  const { makeObject, catalog } = await import('../src/view/objects.js')
  const types = new Set<number>()
  for (const i of catalog.keys()) {
    const { raw } = makeObject(i, [95, 64, 38], undefined)
    const m = orient(raw, [0, 0, 0])
    const solved = solve(m, initial)
    assert(solved.length > 1)
    for (const r of solved) {
      types.add(r.blank.rails.length)
      assert.equal(contours(drawing(r).cut).length, 1 + r.blank.holes.length)
      assert(toSvg(r).includes('id="CUT"'))
    }
  }
  assert(types.size >= 3)
})
test('A4 tiles repeat the same path at exact overlapping offsets', () => {
  const r = solve(orient(raw, [0, 0, 0], 2.2), initial)[0]
  const pages = toPdf(r, initial).split('W n\n').slice(1)
  const coords = pages.map((page) =>
    page
      .match(/([\d.-]+) ([\d.-]+) m /)!
      .slice(1)
      .map((x) => (+x * 25.4) / 72),
  )
  const { w, h } = r.blank.box
  const columns = Math.ceil((w - 10) / 180),
    rows = Math.ceil((h - 10) / 257)
  assert(columns > 1)
  assert.equal(coords.length, columns * rows)
  coords.forEach(([x, y], i) => {
    close(coords[0][0] - x, 180 * (i % columns), 0.0001)
    close(y - coords[0][1], 257 * Math.floor(i / columns), 0.0001)
  })
})
test('forced crossing of the floor fails the pose gate', () => {
  const b = structuredClone(list[0].blank)
  const face = b.faces.find((f) => f.part === 2 && f.hinge)!
  const n = b.rails[face.rail].n
  face.poly[2][0] += 10 * n[0]
  face.poly[2][1] += 10 * n[1]
  assert.equal(clash(b, 1), 'Floor crossing')
  assert(!foldable(b))
})
