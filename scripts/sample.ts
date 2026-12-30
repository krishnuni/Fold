import { cradleExample } from './cradle.ts'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { solve } from '../src/engine/solve.ts'
import { toSvg, toPdf } from '../src/io/export.ts'
import { orient } from '../src/engine/geometry.ts'
import { readModel } from '../src/io/mesh.ts'
import { printableCandidate, wedgeSettings as settings } from '../src/engine/examples.ts'
const bytes = readFileSync('examples/wedge.obj')
const raw = readModel('wedge.obj', new Uint8Array(bytes).buffer)
const results = solve(orient(raw, [0, 0, 0]), settings)
const index = printableCandidate(results)
if (index < 0) throw Error('No single-page wedge candidate')
const r = results[index]
mkdirSync('examples', { recursive: true })
writeFileSync('examples/Fold-wedge.pdf', toPdf(r, settings))
writeFileSync('examples/Fold-wedge.svg', toSvg(r))
writeFileSync('examples/Fold-wedge-full.pdf', toPdf(r, settings, false))
console.log(r.blank.box, r.blank.rails.length, r.blank.area, r.blank.holes.length, r.contact)

const design = cradleExample()
const cradle = design.job.results[design.index]
writeFileSync('examples/Fold-cradle.pdf', toPdf(cradle, design.settings))
writeFileSync('examples/Fold-cradle.svg', toSvg(cradle))
console.log(
  cradle.blank.box,
  cradle.blank.cradle?.ribs.map((r) => [r.id, r.at, r.rise, r.contact]),
)
