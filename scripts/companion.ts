import { cradleExample } from './cradle.ts'
// Pair the actual A4 example in the source tree with an offline guide.
// Run after the production build. Reuse the exact settings from sample.ts.
import { readFileSync, writeFileSync } from 'node:fs'
import { orient } from '../src/engine/geometry.ts'
import { solve } from '../src/engine/solve.ts'
import { readModel } from '../src/io/mesh.ts'
import { embedGuide } from '../src/io/guideFile.ts'
import { toSvg } from '../src/io/export.ts'
import { printableCandidate, wedgeSettings } from '../src/engine/examples.ts'
const raw = readModel('wedge.obj', new Uint8Array(readFileSync('examples/wedge.obj')).buffer)
const mesh = orient(raw, [0, 0, 0])
const results = solve(mesh, wedgeSettings)
const index = printableCandidate(results)
if (index < 0) throw Error('No single-page wedge candidate')
if (toSvg(results[index]) !== readFileSync('examples/Fold-wedge.svg', 'utf8'))
  throw Error('The wedge template has changed. Regenerate the example files first.')
const shell = readFileSync('dist/Fold.html', 'utf8')
writeFileSync(
  'dist/Fold-wedge-guide.html',
  embedGuide(shell, {
    settings: wedgeSettings,
    id: 6,
    dims: [95, 64, 38],
    scale: 1,
    angles: [0, 0, 0],
    input: { name: 'wedge.obj', raw },
    job: { results, offset: mesh.offset, size: mesh.size },
    index,
  }),
)

const sample = cradleExample()
if (toSvg(sample.job.results[sample.index]) !== readFileSync('examples/Fold-cradle.svg', 'utf8'))
  throw Error('Regenerate the cradle example before building its guide.')
writeFileSync('dist/Fold-cradle-guide.html', embedGuide(shell, sample))
