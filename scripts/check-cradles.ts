// Deterministic smoke sweep for the entire generator and cutter. Rejections
// are useful results. A corrupted cut path on an accepted design is a failure.
import assert from 'node:assert/strict'
import { makeObject, catalog } from '../src/view/objects.js'
import { solve, initial, type Settings } from '../src/engine/solve.ts'
import { orient, type V } from '../src/engine/geometry.ts'
import { toSvg, contours, drawing } from '../src/io/export.ts'
let cases = 0,
  paths = 0
for (let i = 0; i < 48; i++) {
  const id = i % 6
  const angles: V = i < 24 ? [0, 0, i * 3] : [i % 15, 2 * (i % 12), i * 5]
  const mesh = orient(makeObject(id, [92, 66, 40], undefined).raw, angles)
  const settings: Settings = {
    ...initial,
    sheet: [700, 500],
    cradle: true,
    priority: i % 4,
    t: [0.5, 0.8, 1.2, 1.7][Math.floor(i / 6) % 4],
    lift: 14,
    glue: i % 2 !== 0,
    tabs: i % 2 === 0,
  }
  let results
  try {
    results = solve(mesh, settings)
  } catch (e) {
    if (!(e instanceof Error) || !e.message.startsWith('No balanced cradle')) throw e
    console.log('No balanced layout', catalog[id], angles)
    continue
  }
  cases++
  for (const r of results) {
    const d = drawing(r)
    const loops = contours(d.cut)
    assert.equal(loops.length, r.blank.holes.length + 5)
    assert.ok(loops.flat().every(([x, y]) => x >= 0 && y >= 0 && x <= d.w && y <= d.h))
    assert.doesNotMatch(toSvg(r), /NaN|Infinity/)
    paths++
  }
}
assert.ok(cases > 0)
console.log(cases, 'of 48 configurations accepted,', paths, 'patterns checked')
