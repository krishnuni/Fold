import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeObject, catalog } from '../src/view/objects.js'
import { orient } from '../src/engine/geometry.ts'
import { solve, initial } from '../src/engine/solve.ts'
import { makeGuide, guidePose } from '../src/engine/guide.ts'
import { pose, clash } from '../src/engine/fold.ts'

for (const tabs of [true, false])
  test(
    (tabs ? 'Lock' : 'Glue') + ' guide visits each hinge once and ends on the original folded geometry',
    () => {
      for (const id of catalog.keys()) {
        const { raw } = makeObject(id, [95, 64, 38], undefined)
        for (const { blank: b, folds } of solve(orient(raw, [0, 0, 0]), {
          ...initial,
          tabs,
          glue: !tabs,
        })) {
          const plan = makeGuide(b)
          assert.equal(plan.steps.length, folds + 1)
          assert.equal(new Set(plan.steps.map((s) => s.face)).size, folds + 1)
          assert.equal(plan.chapters.length, 5)
          assert.deepEqual(pose(b, guidePose(plan, 0)), pose(b, 0))
          for (const s of plan.steps.slice(0, -1)) {
            assert(b.faces[s.face].hinge)
            const before = pose(b, guidePose(plan, s.start))
            for (const f of [0.2, 0.45, 0.7, 1]) {
              const state = guidePose(plan, s.start + (s.end - s.start) * f)
              assert.equal(clash(b, state), '', catalog[id] + ' ' + s.title + ' ' + s.rail)
              const during = pose(b, state)
              before[s.face]
                .slice(0, 2)
                .flat()
                .forEach((v, i) => assert(Math.abs(v - during[s.face].flat()[i]) < 1e-7))
              assert.equal(state.lift, 1)
            }
          }
          const final = guidePose(plan, plan.duration)
          assert.equal(final.lift, 0)
          assert.equal(final.turn, 0)
          const target = pose(b, 1).flat(2)
          pose(b, final)
            .flat(2)
            .forEach((v, i) => assert(Math.abs(v - target[i]) < 1e-6))
        }
      }
    },
  )
test('only the selected tongue folds, with an underside view for locking', () => {
  const b = solve(orient(makeObject(0, [], undefined).raw, [0, 0, 0]), initial)[0].blank
  const p = makeGuide(b),
    i = p.steps.findIndex((s, j) => s.part === 3 && p.steps[j + 1]?.rail === s.rail),
    s = p.steps[i],
    next = p.steps[i + 1]
  const m = guidePose(p, s.end - 480)
  assert.equal(m.turn, 1)
  assert.equal(m.active, s.face)
  assert(m.progress > 0 && m.progress < 1)
  assert(!m.angles[next.face])
  assert.equal(s.rail, next.rail)
  const a = pose(b, m),
    start = pose(b, guidePose(p, s.start))
  assert.notDeepEqual(a[s.face], start[s.face])
  assert.deepEqual(a[next.face], start[next.face])
})
