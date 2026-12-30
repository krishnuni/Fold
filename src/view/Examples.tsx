import cradle from '../../examples/Fold-cradle.svg?raw'
import wedge from '../../examples/Fold-wedge.svg?raw'
import { Icon } from './widgets.tsx'
import type { Study } from '../engine/examples.ts'

// These are the actual cutter paths. The study list thickens and recolours
// them at icon scale, leaving the files and their manufacturing units intact.
function illustration(pattern: string, ink: string) {
  const art = pattern
    .replace('stroke-width=".16"', 'stroke-width="2.2" stroke-linejoin="round"')
    .replace('#151618', ink)
    .replace('#235998', '#f4f1e5')
    .replace('#ca4322', ink)
  return 'data:image/svg+xml,' + encodeURIComponent(art)
}
const studies = [
  {
    id: 'cradle',
    name: 'Tilted ellipsoid',
    detail: 'Four interlocking ribs',
    diagram: illustration(cradle, '#b7a8ff'),
  },
  {
    id: 'wedge',
    name: 'Clipped wedge',
    detail: 'Five rails from an OBJ',
    diagram: illustration(wedge, '#ff6939'),
  },
] as const
export function Examples({
  choose,
  about,
}: {
  choose: (id: Study | 'camera') => void
  about: () => void
}) {
  return (
    <>
      <p>
        Try a design you can cut from a single A4 sheet of 0.5 mm board. Each example replaces the
        current design.
      </p>
      <div className="studies">
        {studies.map((s) => (
          <button key={s.id} onClick={() => choose(s.id)} aria-label={'Open ' + s.name}>
            <img alt="" width="88" height="88" src={s.diagram} />
            <span>
              <strong>{s.name}</strong>
              <span>{s.detail}</span>
            </span>
            <Icon name="arrow" />
          </button>
        ))}
      </div>
      <div className="studyFooter">
        <button onClick={() => choose('camera')}>
          <Icon name="reset" size={15} /> Studio camera
        </button>
        <button onClick={about}>
          Using Fold <Icon name="right" size={15} />
        </button>
      </div>
    </>
  )
}
