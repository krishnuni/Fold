import type { Cradle } from '../engine/cradle.ts'
import { interpolate } from '../engine/sections.ts'
import { Icon } from './widgets.tsx'

export function Profiles({ cradle: c, onPick }: { cradle: Cradle; onPick: (i: number) => void }) {
  const width = Math.max(...c.ribs.map((r) => r.right - r.left))
  const h = Math.max(...c.ribs.flatMap((r) => r.crown.map((p) => p[1])))
  return (
    <>
      <p>
        Orange marks the projected length within 0.5 mm of the underside. Select a rib to see where it
        sits in the tray.
      </p>
      <div className="profiles">
        {c.ribs.map((r, i) => {
          const margin = width * 0.018
          const left = (r.left + r.right - width) / 2
          return (
            <button key={r.id} onClick={() => onPick(i)} aria-label={'Locate ' + r.id}>
              <span>
                <strong>{r.id}</strong>
                <small>
                  {r.axis ? 'X' : 'Y'} {r.at > 0 ? '+' : ''}
                  {r.at}
                </small>
              </span>
              <svg
                viewBox={[left - margin, -h - margin, width + 2 * margin, h + margin * 2].join(' ')}
                aria-hidden
              >
                <g transform="scale(1,-1)">
                  <path d={'M' + r.loop.map((p) => p.join(' ')).join('L') + 'Z'} fill="#bcb2ed" />
                  {r.near.map(([a, b], j) => {
                    const section = [
                      [a, interpolate(r.crown, a)],
                      ...r.crown.filter(([u]) => a < u && u < b),
                      [b, interpolate(r.crown, b)],
                    ]
                    return (
                      <polyline
                        key={j}
                        points={section.map((p) => p.join(',')).join(' ')}
                        fill="none"
                        stroke="#ff743d"
                        strokeWidth={width * 0.014}
                        strokeLinecap="round"
                      />
                    )
                  })}
                </g>
              </svg>
              <span>{r.contact.toFixed(1)} mm</span>
              <Icon name="open" size={15} />
            </button>
          )
        })}
      </div>
      <p>
        Slot width {+c.slot.toFixed(2)} mm · Object lift {c.lift} mm · {c.tried} joint layouts checked
      </p>
      <p>
        The contact outline surrounds the footprint centre by {c.margin.toFixed(1)} mm at its narrowest.
        Weight distribution is unknown. Check for rocking with a dummy object.
      </p>
    </>
  )
}
