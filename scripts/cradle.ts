import { makeObject } from '../src/view/objects.js'
import { solve } from '../src/engine/solve.ts'
import { orient } from '../src/engine/geometry.ts'
import {
  cradleDims as dims,
  cradleAngles as angles,
  cradleSettings as settings,
  printableCandidate,
} from '../src/engine/examples.ts'
import type { Snapshot } from '../src/io/guideFile.ts'

// Tilt a curved object so the two transverse profiles have different depths.
// Prefer the least stock on a single printable A4 pattern page.
export function cradleExample(): Snapshot {
  const mesh = orient(makeObject(5, dims, undefined).raw, angles)
  const results = solve(mesh, settings)
  const index = printableCandidate(results)
  if (index < 0) throw Error('No single-page cradle candidate')
  return {
    settings,
    id: 5,
    dims,
    angles,
    scale: 1,
    index,
    job: { results, size: mesh.size, offset: mesh.offset },
  }
}
