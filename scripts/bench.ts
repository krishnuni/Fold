import { cpus, arch, release, platform } from 'node:os'
import { makeObject } from '../src/view/objects.js'
import { orient } from '../src/engine/geometry.ts'
import { initial, solve } from '../src/engine/solve.ts'
import { readFileSync } from 'node:fs'
import { readModel } from '../src/io/mesh.ts'
import { pose } from '../src/engine/fold.ts'
import { guidePose, makeGuide } from '../src/engine/guide.ts'
import { toPdf } from '../src/io/export.ts'
function timed(name: string, f: () => unknown) {
  for (let i = 0; i < 5; i++) f()
  const values = []
  for (let i = 0; i < 30; i++) {
    const t = performance.now()
    f()
    values.push(performance.now() - t)
  }
  values.sort((a, b) => a - b)
  console.log(
    name,
    'median',
    ((values[14] + values[15]) / 2).toFixed(3),
    'ms · p95',
    values[28].toFixed(3),
    'ms',
  )
}
console.log(cpus()[0].model, arch(), platform(), release(), process.version)
// The camera's printed wordmark is cosmetic. No canvas is needed for geometry.
const samples = [
  ['Wedge', readModel('wedge.obj', new Uint8Array(readFileSync('examples/wedge.obj')).buffer)],
  ['Speaker', makeObject(1, [], undefined).raw],
  ['Camera', makeObject(0, [], undefined).raw],
] as const
for (const [name, xyz] of samples) {
  const run = () => solve(orient(xyz, [0, 0, 0]), initial)
  const r = run()[0]
  timed(name + ' · ' + xyz.length / 9 + ' triangles', run)
  timed(name + ' · fitted cradle', () => solve(orient(xyz, [0, 0, 0]), { ...initial, cradle: true }))
  timed('101 poses', () => {
    for (let i = 0; i <= 100; i++) pose(r.blank, i / 100)
  })
  const plan = makeGuide(r.blank)
  timed('101 guided poses', () => {
    for (let i = 0; i <= 100; i++) pose(r.blank, guidePose(plan, (plan.duration * i) / 100))
  })
  timed('A4 PDF', () => toPdf(r, initial))
}
