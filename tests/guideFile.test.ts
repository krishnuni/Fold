import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  decodeSnapshot,
  encodeSnapshot,
  embedGuide,
  marker,
  type Snapshot,
} from '../src/io/guideFile.ts'
import { toSvg, toPdf } from '../src/io/export.ts'
import { readModel } from '../src/io/mesh.ts'
import { orient } from '../src/engine/geometry.ts'
import { initial, solve } from '../src/engine/solve.ts'
import { makeGuide, guidePose } from '../src/engine/guide.ts'

function wedge(): Snapshot {
  const raw = readModel('wedge.obj', new Uint8Array(readFileSync('examples/wedge.obj')).buffer)
  const { offset, size } = orient(raw, [0, 0, 0])
  const settings = { ...initial, t: 0.5, sheet: [297, 210] as [number, number], gap: 3, reinforce: 0 }
  const results = solve(orient(raw, [0, 0, 0]), settings)
  return {
    settings,
    id: 6,
    dims: [95, 64, 38],
    scale: 1,
    angles: [0, 0, 0],
    input: { name: '</script><em>&.obj', raw },
    job: { results, offset, size },
    index: 0,
  }
}

test('saved A4 guide recovers the exact mesh, print paths and individual scores', () => {
  const data = wedge()
  const encoded = encodeSnapshot(data)
  assert(!encoded.includes('<'))
  const saved = decodeSnapshot(encoded)
  assert.deepEqual(saved.input, data.input)
  const r = saved.job.results[saved.index]
  assert.equal(toSvg(r), readFileSync('examples/Fold-wedge.svg', 'utf8'))
  assert.equal(toPdf(r, saved.settings), readFileSync('examples/Fold-wedge.pdf', 'utf8'))
  const plan = makeGuide(r.blank)
  assert.equal(plan.steps.length, 21)
  assert.equal(plan.steps.filter((step) => step.direction === 'Mountain').length, 5)
  assert.equal(plan.steps.at(-1)?.direction, 'Load')
})

test('a second export replaces the old design and leaves out unrelated imports', () => {
  const design = wedge()
  const shell = '<html><body>' + marker + '</script></body></html>'
  const first = embedGuide(shell, design)
  const replacement = embedGuide(first, { ...design, id: 0 })
  assert(!replacement.includes('"vertices"'))
  assert(!replacement.includes('.obj'))
  assert.equal(replacement, embedGuide(shell, { ...design, id: 0 }))
  assert.throws(() => embedGuide('empty', design))
  assert.throws(() => decodeSnapshot('{}'))
})

test('saved alternate candidate retains its order and crease map', () => {
  const data = wedge()
  assert(data.job.results.length > 1)
  data.index = data.job.results.length - 1
  const copy = decodeSnapshot(encodeSnapshot(data))
  assert.equal(copy.index, data.index)
  assert.equal(toSvg(copy.job.results[copy.index]), toSvg(data.job.results[data.index]))
  assert.deepEqual(
    makeGuide(copy.job.results[copy.index].blank),
    makeGuide(data.job.results[data.index].blank),
  )
})

test('reduced motion visits discrete poses with no intermediate turn or lift', () => {
  const plan = makeGuide(wedge().job.results[0].blank)
  const state = (ms: number) => guidePose(plan, ms, true)
  for (let ms = 0; ms < plan.duration; ms += 90) {
    const { angles, turn, lift, framing } = state(ms)
    assert([turn, lift, framing, ...angles.filter(Number.isFinite)].every((v) => v === 0 || v === 1))
  }
  assert.equal(state(-1).index, 0)
  assert.equal(state(Infinity).index, plan.steps.length - 1)
})
