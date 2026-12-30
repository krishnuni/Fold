// The live presets and the printable companion builds share a single set of
// physical inputs. Candidate order depends on the selected objective.
import { initial, type Settings } from './solve.ts'
import type { V } from './geometry.ts'

export type Study = 'wedge' | 'cradle'
export const wedgeSettings: Settings = { ...initial, sheet: [297, 210], t: 0.5, gap: 3, reinforce: 0 }
export const cradleSettings: Settings = { ...wedgeSettings, cradle: true, lift: 8, priority: 1 }
export const cradleDims: V = [58, 35, 22]
export const cradleAngles: V = [0, 12, 0]
// A4 in portrait, with 10 mm side margins and 15 mm above and below.
// Rank order is meaningful, but rotated stock fit alone does not guarantee a one-tile print.
export function printableCandidate(results: readonly { blank: { box: { w: number; h: number } } }[]) {
  return results.findIndex((r) => r.blank.box.w <= 190 && r.blank.box.h <= 267)
}
