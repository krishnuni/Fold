import { solve } from './solve.ts'
import { orient } from './geometry.ts'
import { readModel } from '../io/mesh.ts'
self.onmessage = ({ data: d }) => {
  try {
    if (d.file) {
      self.postMessage({ raw: readModel(d.file, d.bytes) })
      return
    }
    const mesh = orient(d.raw, d.angles, d.scale)
    self.postMessage({ results: solve(mesh, d.settings), size: mesh.size, offset: mesh.offset })
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
