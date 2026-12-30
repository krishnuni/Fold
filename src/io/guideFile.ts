import type { Settings, Result } from '../engine/solve.ts'
import type { V } from '../engine/geometry.ts'

export type SolvedJob = { results: Result[]; offset: V; size: V }
export type ModelFile = { name: string; raw: Float32Array }
export type Snapshot = {
  settings: Settings
  id: number
  dims: V
  angles: V
  scale: number
  input?: ModelFile
  index: number
  job: SolvedJob
}

// The exported file uses the very same editor, JS, fonts and engine as its
// parent. Include only the selected mesh. Chunks avoid the call stack limit
// for large OBJ files. Restrict markup interpolation to inert JSON.
export function encodeSnapshot(design: Snapshot) {
  let input
  if (design.id === 6) {
    if (!design.input) throw Error('The imported mesh is missing.')
    const { name, raw } = design.input
    const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
    const chunks: string[] = []
    for (let i = 0; i < bytes.length; i += 16384)
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 16384)))
    input = { name, vertices: btoa(chunks.join('')) }
  }
  return JSON.stringify({ ...design, input })
    .replaceAll('<', '\\u003c')
    .replaceAll('&', '\\u0026')
}

export function decodeSnapshot(data: string): Snapshot {
  const saved = JSON.parse(data)
  if (
    !saved.job?.results?.[saved.index]?.blank ||
    !saved.settings ||
    !Number.isInteger(saved.id) ||
    saved.id < 0 ||
    saved.id > 6
  )
    throw Error('Incomplete guide.')
  if (saved.id === 6) {
    const bytes = Uint8Array.from(atob(saved.input.vertices), (c) => c.charCodeAt(0))
    if (!bytes.length || bytes.length % 36 || bytes.length > 3600000) throw Error('Invalid mesh length.')
    saved.input = { name: saved.input.name, raw: new Float32Array(bytes.buffer) }
  }
  return saved
}

// Use a reserved, inert script in the distribution shell. Re-exporting a
// saved guide replaces the payload. There is no nested copy of the app.
export const marker = '<script type="application/json" id="fold-design">'
export function embedGuide(shell: string, design: Snapshot) {
  const start = shell.lastIndexOf(marker)
  const end = shell.indexOf('</script>', start + marker.length)
  if (start < 0 || end < 0) throw Error('Build Fold before exporting a guide.')
  return shell.slice(0, start + marker.length) + encodeSnapshot(design) + shell.slice(end)
}
