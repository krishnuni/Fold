import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cradleExample } from '../scripts/cradle.ts'
import { printableCandidate } from '../src/engine/examples.ts'
import { toPdf, toSvg } from '../src/io/export.ts'

test('a print example keeps solver order within the portrait A4 drawing frame', () => {
  const candidate = (w: number, h: number) => ({ blank: { box: { w, h } } })
  const tooWide = candidate(190.001, 174)
  const tooHigh = candidate(167, 267.001)
  assert.equal(printableCandidate([]), -1)
  assert.equal(printableCandidate([tooWide, tooHigh]), -1)
  assert.equal(printableCandidate([tooWide, tooHigh, candidate(190, 267), candidate(125, 90)]), 2)
})

test('the tilted example solves to the four printed rib contours on one pattern page', () => {
  const { job, index, settings } = cradleExample()
  const result = job.results[index]
  assert.equal(result.blank.cradle?.ribs.length, 4)
  const pdf = toPdf(result, settings)
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length, 2) // numbered instructions and one A4 tile
  assert.equal(pdf, readFileSync('examples/Fold-cradle.pdf', 'utf8'))
  assert.equal(toSvg(result), readFileSync('examples/Fold-cradle.svg', 'utf8'))
})
