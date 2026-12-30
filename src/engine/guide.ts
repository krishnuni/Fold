import type { Blank } from './blank.ts'
import { clamp } from './geometry.ts'

// Guides order scored panels, loose ribs and final loading. Two tongues on one
// rail share the return frame but have independent mountain folds.
export type Cue = {
  face: number
  part: number
  rail: number
  title: string
  detail: string
  start: number
  end: number
  direction: 'Valley' | 'Mountain' | 'Load' | 'Insert'
}
export type Guide = { steps: Cue[]; chapters: number[]; duration: number }
export type GuidePose = {
  angles: number[]
  active: number
  index: number
  turn: number
  lift: number
  framing: number
  flat: boolean
  staging: number
  progress: number
}
const names = ['Raise walls', 'Form bridges', 'Bend returns', 'Lock tabs', 'Fold feet', 'Load object']
export function makeGuide(blank: Blank): Guide {
  const steps: Cue[] = [],
    chapters: number[] = []
  let duration = 0
  for (const part of blank.lock ? [2, 1, 0, 3] : [4, 2, 1, 0]) {
    chapters.push(steps.length)
    blank.faces.forEach((face, i) => {
      if (face.part !== part || !face.hinge) return
      const rail = String.fromCharCode(65 + face.rail)
      const detail = [
        blank.lock
          ? 'Stand wall ' + rail + ' upright. Feed its tabs through the slots in the floor.'
          : 'Apply adhesive under the foot. Raise wall ' + rail + ' and hold the foot down until set.',
        'Fold bridge ' + rail + ' up until the return lies above the outside wall.',
        'Bend the outer strip of rail ' + rail + ' towards the printed face. Keep the bridge flat.',
        'From underneath, bend ' +
          face.id.split(' · ')[1].toLowerCase() +
          ' of rail ' +
          rail +
          ' towards the centre of the floor.',
        'Turn the glue flap on rail ' + rail + ' up towards the printed face. Leave it dry for now.',
      ][part]
      const durationMs = part === 0 ? 1320 : 1050
      const start = duration
      duration += durationMs + (part === 3 && steps.length === chapters.at(-1) ? 1250 : 0)
      steps.push({
        face: i,
        part,
        rail: face.rail,
        title: names[part],
        detail,
        direction: part === 3 ? 'Mountain' : 'Valley',
        start,
        end: duration,
      })
    })
  }
  if (blank.cradle) {
    steps[0].detail = 'Set the four loose ribs aside. ' + steps[0].detail
    chapters.push(steps.length)
    blank.cradle.ribs.forEach((_, i) => {
      const face = blank.faces.length - 4 + i
      const end = duration + 1450 + (i === 0 && blank.lock ? 1230 : 0)
      const detail = [
        'Hold X1 on the front marks, slots up. Point the + end to the right.',
        'Hold X2 parallel behind X1, slots up and + end to the right.',
        'Lower Y1 on the left, slots down and + end to the back. Engage both X ribs.',
        'Slide Y2 down on the right, + end to the back. Check all four bases sit flat.',
      ][i]
      steps.push({
        face,
        rail: blank.faces[face].rail,
        part: 6,
        title: 'Fit cradle',
        detail,
        direction: 'Insert',
        start: duration,
        end,
      })
      duration = end
    })
  }
  chapters.push(steps.length)
  steps.push({
    face: -1,
    part: 5,
    rail: -1,
    title: names[5],
    detail: blank.cradle
      ? 'Centre the object over the profiles and lower it vertically. Check for rocking.'
      : blank.lock
        ? 'Check every tab sits flat. Lower a test object straight in from above.'
        : 'Let the adhesive cure. Lower a test object straight in from above.',
    direction: 'Load',
    start: duration,
    end: duration + 2600,
  })
  return { steps, chapters, duration: duration + 2600 }
}
function ease(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export function guidePose(plan: Guide, ms: number, reduced = false): GuidePose {
  const elapsed = clamp(ms, 0, plan.duration)
  let index = 0
  while (index + 1 < plan.steps.length && plan.steps[index + 1].start <= elapsed) index++
  const step = plan.steps[index],
    under = plan.steps[plan.chapters[3]],
    end = plan.steps.at(-1)!
  const upright = plan.steps[plan.chapters[4]]
  const flip =
    step.part === 3 && index === plan.chapters[3]
      ? 1250
      : step.part === 6 && index === plan.chapters[4] && under.part === 3
        ? 1230
        : 0
  const angles: number[] = []
  for (let i = 0; i < index; i++) angles[plan.steps[i].face] = 1
  const fraction = (elapsed - step.start - flip) / (step.end - step.start - flip)
  const fractionTurn = ease((fraction - 0.1) / 0.78)
  const progress = reduced ? Math.round(fractionTurn) : fractionTurn
  if (step.face >= 0) angles[step.face] = progress
  const turn =
    under.part !== 3 ? 0 : ease((elapsed - under.start) / 1180) - ease((elapsed - upright.start) / 1080)
  // First turn the insert over, then smoothly include the seated object in
  // the camera bounds. Its arrival from above must not reframe every shot.
  const framing = ease((elapsed - end.start - 300) / 830)
  const staging =
    upright.part === 6
      ? ease((elapsed - upright.start + (under.part === 3 ? 0 : 620)) / 790) * (1 - framing)
      : 0
  const lift = elapsed < end.start ? 1 : 1 - ease(((elapsed - end.start) / 2600 - 0.47) / 0.43)
  return {
    angles,
    flat: index === 0 && progress === 0,
    staging: reduced ? Math.round(staging) : staging,
    active: step.face,
    index,
    progress,
    turn: reduced ? Math.round(turn) : turn,
    lift: reduced ? Math.round(lift) : lift,
    framing: reduced ? Math.round(framing) : framing,
  }
}
