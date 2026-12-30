import { ribMarks } from './marks.ts'
import { stocks, type Result, type Settings } from '../engine/solve.ts'
import type { P } from '../engine/geometry.ts'
import type { Segment } from '../engine/blank.ts'
const round = (v: number) => +v.toFixed(4)
export function drawing({ blank: b }: Result) {
  const { x, y, w, h } = b.box
  const pos = ([a, c]: P): P => [round(a - x), round(h - c + y)]
  const move = ([a, c]: Segment): Segment => [pos(a), pos(c)]
  const creases = b.faces.filter((f) => f.hinge)
  const marks = (top: boolean) =>
    creases.filter((f) => (f.part === 3) === top).map((f) => move(f.hinge!))
  return {
    w: round(w),
    h: round(h),
    cut: b.cuts.map(move),
    valley: marks(false),
    mountain: marks(true),
    pos,
  }
}
// Join segments into closed, continuous cutter paths. Interior loops go first.
export function contours(segments: Segment[]) {
  const byPoint = new Map<string, number[]>(),
    unused = new Set<number>()
  segments.forEach((ab, k) => {
    unused.add(k)
    for (const p of ab) {
      const key = p.join(',')
      if (!byPoint.has(key)) byPoint.set(key, [])
      byPoint.get(key)!.push(k)
    }
  })
  for (const edges of byPoint.values())
    if (edges.length !== 2) throw Error('Open or branching cut contour')
  const loops: P[][] = []
  while (unused.size) {
    const first = unused.values().next().value!
    let p = segments[first][0]
    const loop = [p]
    do {
      const index = byPoint.get(p.join(','))!.find((k) => unused.has(k))
      if (index === undefined) throw Error('Unclosed outline')
      unused.delete(index)
      const [a, b] = segments[index]
      p = a.join(',') === p.join(',') ? b : a
      loop.push(p)
    } while (p.join(',') !== loop[0].join(','))
    loops.push(loop.slice(0, -1))
  }
  return loops.reverse()
}
export function toSvg(r: Result) {
  const { w, h, cut, valley, mountain } = drawing(r)
  const lines = (s: Segment[]) => s.map(([a, b]) => 'M' + a.join(' ') + 'L' + b.join(' ')).join(' ')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    'mm" height="' +
    h +
    'mm" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" fill="none" stroke-width=".16">\n' +
    '<title>Fold | 1:1 mm | Set CUT to cut and both other layers to score</title>\n' +
    '<path id="CUT" stroke="#151618" d="' +
    contours(cut)
      .map((loop) => 'M' + loop.map((p) => p.join(' ')).join('L') + 'Z')
      .join(' ') +
    '"/>\n' +
    '<path id="VALLEY" stroke="#235998" stroke-dasharray="3 1.5" d="' +
    lines(valley) +
    '"/>\n' +
    '<path id="MOUNTAIN" stroke="#ca4322" stroke-dasharray="5 1 1 1" d="' +
    lines(mountain) +
    '"/>\n</svg>'
  )
}
export function instructions(r: Result) {
  return [
    'Cut the solid outlines' +
      (r.blank.lock ? ' and remove all slot centres.' : '.') +
      ' Keep the printed face up.',
    'Score the blue dashes as valleys' + (r.blank.lock ? ' and the red dash-dots as mountains.' : '.'),
    ...(r.blank.lock
      ? [
          'Bend the narrow returns up 90 degrees at their bridge seams.',
          'Fold the bridges up 90 degrees so the returns lie above the walls.',
          'Lift each wall 90 degrees. Guide the tongues down through the slots.',
          'Fold the tips under the floor towards its centre. Check they stay flat.',
        ]
      : [
          'Fold the feet up 90 degrees at the ends of the returns.',
          'Bend returns and then bridges up 90 degrees at their seams.',
          'Apply adhesive under the feet. Raise walls upright and hold until set.',
        ]),
    ...(r.blank.cradle
      ? [
          'Set the four loose ribs on the dotted floor marks. Do not cut or score the dots.',
          'Hold X1 at the front and X2 behind it, slots up. Face the + ends to the right.',
          'Lower Y1 on the left and Y2 on the right, slots down, + ends to the back.',
          'Check the four joints sit flat. The grid is loose. Object lift is ' +
            r.blank.cradle.lift +
            ' mm.',
        ]
      : []),
    'Test the fit from above with a dummy object before loading the real one.',
  ]
}
const pt = (mm: number) => round((mm * 72) / 25.4)
const plain = (s: string) => s.replace(/[^ -~]/g, ' ').replace(/[()\\]/g, '\\$&')
function documentPdf(pages: { w: number; h: number; ops: string }[]) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') +
      '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const { w, h, ops } of pages) {
    objs.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        pt(w) +
        ' ' +
        pt(h) +
        '] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
        (objs.length + 2) +
        ' 0 R >>',
    )
    objs.push('<< /Length ' + ops.length + ' >>\nstream\n' + ops + '\nendstream')
  }
  let out = '%PDF-1.4\n',
    xref = '0000000000 65535 f \n'
  objs.forEach((s, i) => {
    xref += String(out.length).padStart(10, '0') + ' 00000 n \n'
    out += i + 1 + ' 0 obj\n' + s + '\nendobj\n'
  })
  return (
    out +
    'xref\n0 ' +
    (objs.length + 1) +
    '\n' +
    xref +
    'trailer\n<< /Size ' +
    (objs.length + 1) +
    ' /Root 1 0 R >>\nstartxref\n' +
    out.length +
    '\n%%EOF\n'
  )
}
export function toPdf(r: Result, s: Settings, tiled = true) {
  const { w, h, cut, valley, mountain, pos } = drawing(r)
  const nx = tiled ? Math.ceil(Math.max(0.01, w - 10) / 180) : 1,
    ny = tiled ? Math.ceil(Math.max(0.01, h - 10) / 257) : 1
  const pages: { w: number; h: number; ops: string }[] = []
  let W = 210,
    H = 297,
    ops = ''
  function label(x: number, y: number, str: string, sz = 10) {
    ops += 'BT /F1 ' + sz + ' Tf ' + pt(x) + ' ' + pt(H - y) + ' Td (' + plain(str) + ') Tj ET\n'
  }
  function line(a: P, b: P) {
    ops += pt(a[0]) + ' ' + pt(H - a[1]) + ' m ' + pt(b[0]) + ' ' + pt(H - b[1]) + ' l S\n'
  }
  function scale(y: number) {
    ops += '0 G 0.5 w [] 0 d\n'
    line([11, y], [61, y])
    for (let k = 0; k <= 5; k++) line([11 + 10 * k, y - 1.4], [11 + 10 * k, y + 1.4])
    label(65, y + 1, '50 mm   /   Print at 100%', 8)
  }
  function draw(x: number, y: number, k: number) {
    const p = ([u, v]: P): P => [x + k * u, y + k * v]
    ops += '0.10 0.11 0.12 RG 0.48 w [] 0 d\n'
    for (const [a, b] of cut) line(p(a), p(b))
    ops += '0.12 0.32 0.63 RG [6 3] 0 d\n'
    for (const [a, b] of valley) line(p(a), p(b))
    ops += '0.82 0.2 0.1 RG [9 2 2 2] 0 d\n'
    for (const [a, b] of mountain) line(p(a), p(b))
    if (r.blank.cradle) {
      ops += '0.50 G 0.42 w [1 3] 0 d 0.29 g\n'
      for (const m of ribMarks(r.blank)) {
        line(p(pos(m.line[0])), p(pos(m.line[1])))
        function tag(a: P, text: string, shift = 0) {
          const [u, v] = p(pos(a))
          label(u - (text === '+' ? 0.75 : 1.36) * k, v + (0.82 + shift) * k, text, round(6.5 * k))
        }
        tag(m.tag, m.id)
        tag(m.plus, '+')
        if (m.id.startsWith('X')) tag(m.station, m.id, -1.8)
        else tag([m.station[0] + 2, m.station[1]], m.id)
      }
      ops += '0 g\n'
    }
  }
  label(14, 21, 'Fold    /    Assembly guide', 23)
  label(
    14,
    32,
    stocks[s.stock] +
      '   ' +
      s.t +
      ' mm     /     Blank ' +
      w.toFixed(2) +
      ' x ' +
      h.toFixed(2) +
      ' mm     /     ' +
      r.folds +
      ' folds',
  )
  label(
    14,
    39,
    'Stock ' +
      s.sheet.join(' x ') +
      ' mm' +
      (r.rotated ? ' (rotate blank 90 degrees)' : '') +
      '     /     ' +
      (r.blank.lock ? 'Locking tabs' : 'Glue feet') +
      '     /     ' +
      r.blank.rails.length +
      ' rails',
  )
  const k = Math.min(164 / w, 92 / h),
    x = (210 - k * w) / 2,
    y = 47 + (92 - k * h) / 2
  draw(x, y, k)
  r.blank.rails.forEach((rail, i) => {
    const [u, v] = pos([
      rail.origin[0] + (rail.u[0] * rail.length) / 2 + (rail.n[0] * rail.h) / 2,
      rail.origin[1] + (rail.u[1] * rail.length) / 2 + (rail.n[1] * rail.h) / 2,
    ])
    label(x + k * u - 1, y + k * v + 1, String.fromCharCode(65 + i), 8)
  })
  label(14, 150, 'Assembly order    /    diagram above is reduced', 14)
  instructions(r).forEach((s, i) => label(14, 161 + i * (r.blank.cradle ? 5.45 : 8), i + 1 + '    ' + s))
  const multi = nx * ny > 1
  label(
    14,
    225,
    tiled
      ? multi
        ? 'A4 tiles    /    ' + nx + ' across by ' + ny + ' down    /    Overlap frames by 10 mm'
        : 'A4    /    The next page contains the full pattern.'
      : 'Full size    /    Use a printer that accepts the next page size.',
    12,
  )
  label(
    14,
    236,
    'Disable Fit to page. Measure the scale below before cutting. Transfer to the specified stock.',
  )
  if (multi)
    label(
      14,
      244,
      'Trim to the grey frames. Match lines across the overlap, tape, then cut through both layers.',
    )
  label(
    14,
    257,
    'Allow ' + s.tol + ' mm cut tolerance and ' + s.score + ' mm fold margin. Test a scrap first.',
  )
  label(
    14,
    265,
    'Prototype only. Open top, no restraint or impact rating. Check all folds, gaps and fastenings.',
  )
  scale(280)
  pages.push({ w: W, h: H, ops })
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      ops = ''
      W = tiled ? 210 : Math.max(160, w + 24)
      H = tiled ? 297 : h + 34
      const bw = W - 20,
        bh = H - 30
      label(
        10,
        10,
        'Fold    /    ' +
          (tiled
            ? 'Row ' + (j + 1) + ' of ' + ny + '     Column ' + (i + 1) + ' of ' + nx
            : 'Full blank') +
          '     /     1:1',
        9,
      )
      const frame = [pt(10), pt(15), pt(bw), pt(bh)].join(' ') + ' re '
      ops += '0.74 G 0.28 w ' + frame + 'S\nq ' + frame + 'W n\n'
      draw(
        (tiled ? 10 + (bw + 180 * (nx - 1) - w) / 2 : (W - w) / 2) - i * 180,
        (tiled ? 15 + (bh + 257 * (ny - 1) - h) / 2 : 17) - j * 257,
        1,
      )
      ops += 'Q\n'
      scale(H - 9)
      pages.push({ w: W, h: H, ops })
    }
  return documentPdf(pages)
}
