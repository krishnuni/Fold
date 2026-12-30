import { ribMarks } from '../io/marks.ts'
import type { Result } from '../engine/solve.ts'
import type { P } from '../engine/geometry.ts'
const paths = {
  sweep: 'M2 18 4 5 22 17ZM2 18 9 4 22 17M2 18 14 4 22 17M2 18 19 5 22 17',
  cube: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  flat: 'M8 2h8v6h6v8h-6v6H8v-6H2V8h6z M8 9v1m0 3v1m8-5v1m0 3v1M10 8h1m2 0h1m-4 8h1m2 0h1',
  split: 'M3 4h18v16H3zM12 4v16',
  import: 'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  expand: 'M9 3H3v6M15 3h6v6M3 15v6h6m12-6v6h-6',
  collapse: 'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  close: 'M5 5l14 14M5 19 19 5',
  eye: 'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  hide: 'M3 3l18 18M2 12q3-5 6-6m4-2q6 0 10 8-1 2-3 4m-3 3Q8 23 2 12',
  adjust: 'M4 7h3m4 0h9M4 17h9m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  stack: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  compare: 'M3 8h17l-4-4m5 12H4l4 4',
  info: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M12 11v6M12 7v.5',
  check: 'm4 12 5 5L20 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  open: 'M5 19 19 5M7 5h12v12',
  cut: 'M7 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M7 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6.5 8.5 21 20M6.5 15.5 21 4',
  play: 'M7 4v16l13-8Z',
  pause: 'M6 5h3v14H6zM15 5h3v14h-3z',
  back: 'M18 5v14L7 12ZM5 5v14',
  rotate: 'M12 2 5 6v8l7 4 7-4V6ZM5 6l7 4 7-4M12 10v8M3 13c-6 10 24 10 18 0',
  camera: 'M3 6h18v13H3zM5 6V4h4v2M16 12.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 9h.5',
  area: 'M3 3h18v18H3z M3 9l6-6M3 15 15 3M3 21 21 3M9 21 21 9M15 21l6-6',
  sheet: 'M4 3h11l5 5v13H4ZM14 3v6h6',
  fold: 'M2 19 9 5l6 14 7-14M9 5h13M2 19h13',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M9 9c0-5 8-4 6 0-1 2-3 2-3 5M12 17v.2',
}
export type Glyph = keyof typeof paths
export function Icon({ name, size = 18 }: { name: Glyph; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={['play', 'pause', 'back'].includes(name) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Tool({
  name,
  title,
  click,
  active = false,
}: {
  name: Glyph
  title: string
  click: () => void
  active?: boolean
}) {
  return (
    <button
      className={'icon ' + (active ? 'active' : '')}
      aria-label={title}
      title={title}
      onClick={click}
    >
      <Icon name={name} />
    </button>
  )
}
export function Numeric({
  value,
  change,
  label,
  unit = 'mm',
  min = 0.1,
  max = 1500,
  step = 0.1,
}: {
  value: number
  change: (n: number) => void
  label: string
  unit?: string
  min?: number
  max?: number
  step?: number
}) {
  const [edit, set] = React.useState<string>()
  function commit() {
    if (edit !== undefined && edit.trim() && Number.isFinite(+edit))
      change(Math.max(min, Math.min(max, +edit)))
    set(undefined)
  }
  return (
    <label className="num">
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        aria-label={label}
        value={edit ?? +value.toFixed(3)}
        onChange={(e) => set(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') set(undefined)
        }}
      />
      <small>{unit}</small>
    </label>
  )
}
export function Choice({
  labels,
  active,
  set,
}: {
  labels: string[]
  active: number
  set: (i: number) => void
}) {
  return (
    <div className="choice">
      {labels.map((l, i) => (
        <button key={l} aria-pressed={active === i} onClick={() => set(i)}>
          {l}
        </button>
      ))}
    </div>
  )
}
const centre = (poly: P[]) =>
  poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length] as P, [0, 0] as P)
export function Net({
  r,
  selected = -1,
  pick,
  mini = false,
}: {
  r: Result
  selected?: number
  pick?: (i: number) => void
  mini?: boolean
}) {
  const {
    box: { x, y, w, h },
    faces,
    cuts,
    holes,
  } = r.blank
  const edge = Math.max(w, h),
    pad = edge * (mini ? 0.035 : 0.115),
    sw = edge * (mini ? 0.006 : 0.0025)
  const path = (p: P[]) => 'M' + p.map((a) => a.join(' ')).join('L')
  return (
    <svg
      className="net"
      viewBox={[x - pad, -y - h - pad, w + pad * 2, h + pad * 2].join(' ')}
      aria-label="Flat cutting pattern"
    >
      <g transform="scale(1,-1)">
        {faces.map(({ poly, id }, i) => (
          <path
            d={path(poly) + 'Z'}
            fill={
              i === selected ? '#ff643a' : faces[i].part === 6 ? '#8477b4' : mini ? '#29272a' : '#242225'
            }
            key={id}
            onClick={
              pick
                ? (e) => {
                    e.stopPropagation()
                    pick(i)
                  }
                : undefined
            }
            role={pick ? 'button' : undefined}
            aria-label={id}
            aria-pressed={pick ? selected === i : undefined}
            tabIndex={pick ? 0 : undefined}
            onKeyDown={(e) => {
              if (pick && [' ', 'Enter'].includes(e.key)) {
                e.preventDefault()
                pick(i)
              }
            }}
          />
        ))}
        <g pointerEvents="none" fill="none" strokeLinecap="round">
          {ribMarks(r.blank).map((m) => (
            <path
              key={m.id}
              d={path(m.line)}
              stroke="#c7bafa"
              strokeDasharray={sw + ' ' + sw * 3}
              strokeWidth={sw}
            />
          ))}
          {holes.map((poly, i) => (
            <path key={i} d={path(poly) + 'Z'} fill="#161517" />
          ))}
          <path d={cuts.map(path).join('')} stroke={mini ? '#e9d8be' : '#f4ead9'} strokeWidth={sw} />
          {faces.map(
            (f, i) =>
              f.hinge && (
                <path
                  key={i}
                  d={path(f.hinge)}
                  stroke={f.part === 3 ? '#b8aff8' : '#ffa475'}
                  strokeWidth={i === selected ? sw * 3 : sw * 1.06}
                  strokeDasharray={
                    f.part === 3 ? [sw * 6, sw * 2, sw, sw * 2].join(' ') : sw * 4 + ' ' + sw * 2
                  }
                />
              ),
          )}
        </g>
      </g>
      {!mini && (
        <g
          pointerEvents="none"
          textAnchor="middle"
          fontFamily="monospace"
          fontSize={pad * 0.29}
          fill="#f8edda"
        >
          {ribMarks(r.blank).map((m) => (
            <g key={m.id} fontSize={Math.min(r.blank.cradle!.lift * 0.56, 5)} fontWeight="bold">
              <text x={m.tag[0]} y={-m.tag[1]} dominantBaseline="central">
                {m.id}
              </text>
              <text x={m.plus[0]} y={-m.plus[1]} dominantBaseline="central">
                +
              </text>
            </g>
          ))}
          {faces.map((f, i) => {
            const [u, v] = centre(f.poly)
            return f.part === 0 ? (
              <text key={i} x={u} y={-v + pad * 0.1}>
                {f.id[0]}
              </text>
            ) : null
          })}
          <path
            fill="none"
            stroke="#8a887f"
            strokeWidth={sw * 0.63}
            d={`M${x} ${-y + pad * 0.35}v${pad * 0.29}m0 ${-pad * 0.145}h${w}m0 ${-pad * 0.145}v${pad * 0.29} M${x + w + pad * 0.32} ${-y}h${pad * 0.29}m${-pad * 0.145} 0v${-h}m${-pad * 0.145} 0h${pad * 0.29}`}
          />
          <text x={x + w / 2} y={-y + pad * 0.93}>
            {w.toFixed(1)} mm
          </text>
          <text transform={`translate(${x + w + pad * 0.87} ${-y - h / 2}) rotate(-90)`}>
            {h.toFixed(1)} mm
          </text>
        </g>
      )}
    </svg>
  )
}
