import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { orient, area, inspect, dot, type Mesh, type P, type V } from '../src/engine/geometry.ts'
import { initial, solve } from '../src/engine/solve.ts'
import { fitCradle, minLift } from '../src/engine/cradle.ts'
import { section, interpolate, xy } from '../src/engine/sections.ts'
import { pose } from '../src/engine/fold.ts'
import { makeGuide, guidePose } from '../src/engine/guide.ts'
import { clearFlat } from '../src/engine/blank.ts'
import { readModel } from '../src/io/mesh.ts'
import { toPdf, toSvg, contours, drawing } from '../src/io/export.ts'
import { decodeSnapshot, encodeSnapshot } from '../src/io/guideFile.ts'
import { ribMarks } from '../src/io/marks.ts'
import { makeObject } from '../src/view/objects.js'
import { cradleExample } from '../scripts/cradle.ts'

const s = { ...initial, cradle: true }
const close = (x: number, y: number, eps = 1e-6) =>
  assert.ok(Math.abs(x - y) < eps, x + ' differs from ' + y)
const demo = cradleExample(),
  result = demo.job.results[demo.index],
  blank = result.blank,
  c = blank.cradle!

// Closed extruded cross-section. The flat and recessed versions have exactly
// the same height, silhouette and footprint, and differ only under the part.
function arch(rise: number) {
  const points = [
    [-40, 0],
    [-14, 0],
    [0, rise],
    [14, 0],
    [40, 0],
  ]
  const vs = points.flatMap(([x, z]) =>
    [-27, 27].flatMap((y) => [z, 32].map((h) => 'v ' + [x, y, h].join(' '))),
  )
  const faces = ['f 1 2 4 3', 'f 17 19 20 18']
  for (let i = 1; i < 17; i += 4)
    for (const [a, b] of [
      [0, 2],
      [2, 3],
      [3, 1],
      [1, 0],
    ])
      faces.push('f ' + [i + a, i + b, i + b + 4, i + a + 4].join(' '))
  return readModel('arch.obj', new TextEncoder().encode([...vs, ...faces].join('\n')).buffer)
}
function asSTL(xyz: Float32Array) {
  const buf = new ArrayBuffer(84 + (50 * xyz.length) / 9),
    d = new DataView(buf)
  d.setUint32(80, xyz.length / 9, true)
  xyz.forEach((v, i) => d.setFloat32(96 + 50 * Math.floor(i / 9) + 4 * (i % 9), v, true))
  return readModel('arch.stl', buf)
}
test('different bottoms with identical convex hulls give different rib cuts from both OBJ and STL', () => {
  const flat = solve(orient(arch(0), [0, 0, 0]), s)[0]
  const high = arch(6)
  const obj = solve(orient(high, [0, 0, 0]), s)[0]
  const stl = solve(orient(asSTL(high), [0, 0, 0]), s)[0]
  assert.deepEqual(flat.outline, obj.outline)
  assert.ok(flat.blank.cradle!.ribs.every((r) => r.rise === 0))
  for (const r of obj.blank.cradle!.ribs.slice(0, 2)) {
    assert.ok(interpolate(r.crown, 0) > s.lift + 5)
    for (const [u, z] of r.crown) assert.ok(z <= s.lift + 6 * Math.max(0, 1 - Math.abs(u) / 14) + 1e-6)
  }
  assert.notEqual(toSvg(flat), toSvg(obj))
  assert.equal(toSvg(obj), toSvg(stl))
})

// Reference vertical ray cast. Independent of slab clipping and knot fitting.
function underside({ xyz }: Mesh, x: number, y: number) {
  let z = Infinity
  for (let i = 0; i < xyz.length; i += 9) {
    const ax = xyz[i],
      ay = xyz[i + 1],
      bx = xyz[i + 3] - ax,
      by = xyz[i + 4] - ay,
      cx = xyz[i + 6] - ax,
      cy = xyz[i + 7] - ay
    const det = bx * cy - by * cx
    if (Math.abs(det) < 1e-10) continue
    const u = ((x - ax) * cy - (y - ay) * cx) / det,
      v = ((y - ay) * bx - (x - ax) * by) / det
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      z = Math.min(z, (1 - u - v) * xyz[i + 2] + u * xyz[i + 5] + v * xyz[i + 8])
  }
  return z
}
test('tilted ellipsoid stays above every rib across both stock faces and mid-plane', () => {
  const mesh = orient(makeObject(5, demo.dims, undefined).raw, demo.angles)
  let checked = 0
  for (const r of c.ribs)
    for (let i = 0; i <= 100; i++)
      for (const f of [-0.5, 0, 0.5]) {
        const u = r.left + ((r.right - r.left) * i) / 100,
          p = xy(r, u)
        p[1 - r.axis] += f * blank.t
        const h = underside(mesh, ...p)
        if (Number.isFinite(h)) {
          checked++
          assert.ok(interpolate(r.crown, u) <= h + c.lift + 1e-5)
        }
      }
  assert.ok(checked > 1100)
  assert.ok(c.margin > 1.5 && c.contact > 0 && c.bearing.length >= 3)
  assert.notDeepEqual(c.ribs[2].crown, c.ribs[3].crown)
})
test('sloping plane uses the lower edge across the whole board thickness', () => {
  const mesh = orient(arch(0), [15, 0, 0])
  const t = 2,
    lift = 15
  const r = section(mesh, { ...s, t }, 0, 0, lift, inspect(mesh).outline)!
  close(interpolate(r.crown, 0), lift + underside(mesh, 0, -t / 2), 1e-5)
  assert.ok(interpolate(r.crown, 0) < lift + underside(mesh, 0, 0) - 0.25)
})
test('sensitive strip removes near contact and invalid dimensions fail safely', () => {
  const mesh = orient(arch(0), [0, 0, 0]),
    outline = inspect(mesh).outline
  const grid = fitCradle(mesh, outline, { ...s, zone: 0, extra: 12 })
  for (const r of grid.ribs)
    for (const [a, b] of r.near) {
      assert.ok(xy(r, a)[0] <= 28 && xy(r, b)[0] <= 28)
    }
  assert.throws(() => fitCradle(mesh, outline, { ...s, zone: 0, extra: 75 }), /balanced cradle/)
  assert.throws(() => solve(mesh, { ...s, lift: minLift(s) - 0.1 }), /cradle lift/)
  assert.throws(() => solve(mesh, { ...s, sheet: [80, 80] }), /Sheet too small/)
  assert.throws(() => solve(orient(arch(0), [0, 0, 0], 0.2), s), /balanced cradle/)
  assert.equal(solve(mesh, initial)[0].blank.cradle, undefined)
})
test('each physical crossing has complementary cut openings and residual board above or below', () => {
  for (const join of [true, false]) {
    const b = solve(orient(arch(5), [0, 0, 0]), {
      ...s,
      t: 1.5,
      tol: 0.35,
      lift: 15,
      tabs: join,
      glue: !join,
    })[0].blank
    const grid = b.cradle!
    close(grid.slot, 2.2)
    for (const rib of grid.ribs) {
      const others = grid.ribs.filter((r) => r.axis !== rib.axis)
      assert.deepEqual(
        rib.slots,
        others.map((r) => r.at),
      )
      for (const u of rib.slots) {
        for (const side of [-1, 1]) {
          const x = u + (side * grid.slot) / 2
          const edge = rib.loop
            .filter((p) => Math.abs(p[0] - x) < 1e-6)
            .map((p) => p[1])
            .sort((a, b) => a - b)
          assert.equal(edge.length, 2)
          close(edge[rib.axis], grid.depth + (rib.axis ? 1 : -1) * 0.175)
          close(edge[1 - rib.axis], rib.axis ? 0 : interpolate(rib.crown, x))
        }
      }
      for (const wall of b.rails)
        for (const u of [rib.left, rib.right]) {
          const inward = wall.base - dot(xy(rib, u), wall.n) - (Math.abs(wall.n[1 - rib.axis]) * b.t) / 2
          assert.ok(inward >= wall.d + b.t / 2)
        }
    }
  }
})
test('four ordered rigid insertions follow the folds, then the object loads', () => {
  const guide = makeGuide(blank),
    start = guide.chapters[4]
  assert.deepEqual(pose(blank, guidePose(guide, 0)), pose(blank, 0))
  assert.equal(start, result.folds)
  assert.equal(guide.steps.length, start + 5)
  assert.equal(guide.steps.at(-1)!.direction, 'Load')
  c.ribs.forEach((r, i) => {
    const cue = guide.steps[start + i],
      f = cue.face
    assert.equal(cue.direction, 'Insert')
    assert.equal(blank.faces[f].hinge, undefined)
    const frames = [0, 0.5, 1].map((p) => pose(blank, guidePose(guide, cue.end - 1450 * (1 - p)))[f])
    for (let k = 0; k < r.loop.length; k++) {
      const [u, z] = r.loop[k]
      for (const frame of frames) {
        close(frame[k][0], xy(r, u)[0])
        close(frame[k][1], xy(r, u)[1])
        close(frame[k][2] - frame[0][2], z)
      }
      assert.ok(frames[0][k][2] > frames[1][k][2] && frames[1][k][2] > frames[2][k][2])
      close(frames[2][k][2], z + blank.t / 2)
    }
  })
})
test('same-sheet placement is rigid, clear, closed and accounted for in stock and waste', () => {
  const marks = ribMarks(blank)
  assert.equal(marks.length, 4)
  assert.ok(clearFlat(blank))
  const flat = pose(blank, 0),
    d = drawing(result),
    paths = contours(d.cut)
  assert.equal(paths.length, blank.holes.length + 5)
  close(
    blank.faces.reduce((a, f) => a + area(f.poly), 0) - blank.holes.reduce((a, h) => a + area(h), 0),
    blank.area,
  )
  close(result.waste + blank.area, demo.settings.sheet[0] * demo.settings.sheet[1])
  assert.equal(d.mountain.length + d.valley.length, result.folds)
  c.ribs.forEach((r, i) => {
    const f = blank.faces.length - 4 + i
    const poly = blank.faces[f].poly
    close(area(poly), area(r.loop))
    assert.deepEqual(
      flat[f],
      poly.map(([x, y]) => [x, y, 0]),
    )
    assert.equal(marks[i].id, r.id)
    const toPlus = Math.hypot(marks[i].plus[0] - poly[0][0], marks[i].plus[1] - poly[0][1])
    assert.ok(toPlus > r.right - r.left - 2)
    for (let j = 1; j < poly.length; j++) {
      const length = (p: P[]) => Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])
      close(length(poly), length(r.loop))
    }
  })
})
test('saved guide, cut paths and 1:1 A4 template agree after reloading', () => {
  const fresh = decodeSnapshot(encodeSnapshot(demo)),
    r = fresh.job.results[fresh.index]
  assert.equal(toSvg(r), readFileSync('examples/Fold-cradle.svg', 'utf8'))
  const pdf = toPdf(r, fresh.settings)
  assert.equal(pdf, readFileSync('examples/Fold-cradle.pdf', 'utf8'))
  assert.match(pdf, /50 mm/)
  assert.equal((pdf.match(/\/MediaBox/g) || []).length, 2)
  assert.ok(drawing(r).w <= 190 && drawing(r).h <= 267)
  for (const m of ribMarks(blank)) assert.ok(pdf.includes('(' + m.id + ')'))
  // Compare an actual notch segment on the full-size PDF to its local length.
  const [a, b] = blank.faces.at(-1)!.poly.slice(2, 4)
  const [x, y] = drawing(r).pos(a),
    [X, Y] = drawing(r).pos(b)
  const pt = (v: number) => +((v * 72) / 25.4).toFixed(4)
  const { w, h } = drawing(r)
  const point = (u: number, v: number) => pt((210 - w) / 2 + u) + ' ' + pt(297 - 15 - (267 - h) / 2 - v)
  assert.ok(pdf.includes(point(x, y) + ' m ' + point(X, Y) + ' l S'))
  close(Math.hypot(X - x, Y - y), c.slot, 0.0002)
})
test('all built-ins fit in their default orientation, including the open corner of the bracket', () => {
  for (let id = 0; id < 6; id++) {
    const mesh = orient(makeObject(id, [95, 64, 38], undefined).raw, [0, 0, 0])
    const best = solve(mesh, s)[0],
      b = best.blank
    assert.equal(b.cradle?.ribs.length, 4)
    assert.ok(b.cradle!.ribs.filter((r) => r.touch.length > 0).length >= 3)
    assert.doesNotThrow(() => contours(drawing(best).cut))
  }
})
