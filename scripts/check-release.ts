import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { marker, decodeSnapshot } from '../src/io/guideFile.ts'
import { toPdf, toSvg } from '../src/io/export.ts'
import { makeGuide } from '../src/engine/guide.ts'
import { printableCandidate } from '../src/engine/examples.ts'

const read = (path: string) => readFileSync(path, 'utf8')
const index = read('dist/index.html')
const assets = Array.from(index.matchAll(/(?:src|href)="([^"]+)"/g), (m) => m[1])
for (const extension of ['.js', '.css']) {
  const file = assets.find((x) => x.endsWith(extension))
  assert.ok(file?.startsWith('./assets/'), 'Production asset must work under /Fold/')
  const path = resolve('dist', file!)
  assert.ok(path.startsWith(resolve('dist') + sep))
  assert.ok(read(path).length > 100)
}
const icon = assets.find((asset) => asset.endsWith('.svg'))
assert.ok(icon?.startsWith('./assets/'))
assert.equal(read('dist/' + icon), read('src/view/mark.svg'))
assert.equal(readFileSync('dist/fold.png').compare(readFileSync('public/fold.png')), 0)
for (const name of ['Fold', 'Fold-wedge-guide', 'Fold-cradle-guide']) {
  const html = read('dist/' + name + '.html')
  assert.ok(html.includes('id="fold-runtime"') && html.includes('id="fold-css"'))
  assert.ok(html.includes('id="fold-notices"'))
  assert.doesNotMatch(html, /<script[^>]*\ssrc=|<link[^>]*rel="stylesheet"/)
  assert.doesNotMatch(html, /<meta\s+property="og:|<link rel="canonical"/)
  assert.ok(html.includes('data:image/svg+xml;base64,'))
  const start = html.lastIndexOf(marker)
  assert.ok(start >= 0)
  const payload = html.slice(start + marker.length, html.indexOf('</script>', start))
  if (name === 'Fold') {
    assert.equal(payload, '')
    continue
  }
  const sample = decodeSnapshot(payload)
  const result = sample.job.results[sample.index]
  assert.equal(printableCandidate(sample.job.results), sample.index)
  const prefix = 'examples/' + name.replace('-guide', '')
  assert.equal(toSvg(result), read(prefix + '.svg'))
  assert.equal(toPdf(result, sample.settings), read(prefix + '.pdf'))
  const plan = makeGuide(result.blank)
  assert.equal(plan.chapters.length, sample.settings.cradle ? 6 : 5)
  console.log(name, result.folds, 'folds, SVG and PDF matched')
}
console.log('Verified the hosted app, offline app, artwork and both guides')
