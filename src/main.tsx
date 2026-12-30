import './vendor/react.js'
import './vendor/react-dom.js'
import './style.css'
import { decodeSnapshot, type SolvedJob, type ModelFile, type Snapshot } from './io/guideFile.ts'
import { saveGuide } from './view/save.ts'
import { type V } from './engine/geometry.ts'
import { type Result, initial, stocks, type Settings } from './engine/solve.ts'
import { makeGuide, guidePose, type GuidePose } from './engine/guide.ts'
import { Examples } from './view/Examples.tsx'
import {
  cradleAngles,
  cradleDims,
  cradleSettings,
  wedgeSettings,
  printableCandidate,
  type Study,
} from './engine/examples.ts'
import wedgeFile from '../examples/wedge.obj?raw'
import { readModel } from './io/mesh.ts'
import { Profiles } from './view/Profiles.tsx'
import { minLift } from './engine/cradle.ts'
import { Identity } from './view/identity.tsx'
import { toPdf, toSvg, instructions } from './io/export.ts'
import Solver from './engine/worker.ts?worker&inline'
import { makeObject, catalog, release } from './view/objects.js'
import { mount } from './view/scene.js'
import { Choice, Icon, Tool, Numeric, Net, type Glyph } from './view/widgets.tsx'
declare const ReactDOM: { createRoot: (el: HTMLElement) => { render: (v: React.ReactElement) => void } }
const { useState, useRef, useEffect, useLayoutEffect, useMemo } = React
const zero: V = [0, 0, 0]

type Modal =
  | 'Examples'
  | 'Object'
  | 'Fabrication settings'
  | 'Compare designs'
  | 'Export'
  | 'Design report'
  | 'Rib profiles'
  | 'Using Fold'
  | 'Import model'
  | 'Assembly'
const mm = (v: number) => +v.toFixed(1)
const flags = ['Balanced', 'Material', 'Coverage', 'Assembly']
const views = ['3D view', 'Split', 'Pattern']
const viewIcons: Glyph[] = ['cube', 'split', 'flat']
function download(content: string, kind: 'svg' | 'pdf' | 'html') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(
      new Blob([content], {
        type:
          kind === 'html'
            ? 'text/html;charset=utf-8'
            : kind === 'svg'
              ? 'image/svg+xml'
              : 'application/pdf',
      }),
    )
  a.href = url
  a.download = kind === 'html' ? 'Fold-assembly.html' : 'Fold-pattern.' + kind
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
function Dialog({
  name,
  close,
  children,
}: {
  name: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={name}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="row">
          <h2>{name}</h2>
          <Tool name="close" title="Close" click={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row field">
      <span>{label}</span>
      {children}
    </div>
  )
}
type ViewState = {
  r: Result
  obj: ReturnType<typeof makeObject>
  time: number
  separation: number
  guide?: GuidePose
  traces: boolean
  angles: V
  scale: number
  stock: number
  show: boolean
  selected: number
  iso: boolean
  offset: V
  size: V
}
function Viewer({
  state,
  pick,
  tools,
  command,
}: {
  state: ViewState
  pick: (i: number) => void
  tools: React.ReactNode
  command: React.MutableRefObject<(s: string) => void>
}) {
  const el = useRef<HTMLDivElement>(null),
    renderer = useRef<ReturnType<typeof mount>>(undefined)
  const [lost, lose] = useState(false)
  useLayoutEffect(() => {
    const v = mount(el.current, pick, () => lose(true))
    renderer.current = v
    if (v) command.current = v.command
    return () => v?.destroy()
  }, [])
  useLayoutEffect(() => {
    renderer.current?.update(state)
  }, [state])
  return (
    <div className="viewer">
      <div
        className="canvas"
        role="application"
        aria-label="Orbit the model with the arrow keys. Plus and minus zoom. Home resets."
        ref={el}
        tabIndex={0}
        onKeyDown={(e) => {
          if (
            ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', '+', '-', '='].includes(e.key)
          ) {
            e.preventDefault()
            command.current(e.key === '=' ? '+' : e.key)
          }
        }}
      />
      {lost && <div className="lost">Graphics context lost. Reload the page or switch to Pattern.</div>}
      <svg className="axes" viewBox="0 0 86 86" aria-hidden>
        {['X', 'Y', 'Z'].map((n, i) => (
          <g key={n} color={['#ff7951', '#8cc2af', '#9ba6dd'][i]}>
            <line x1="43" y1="43" data-name={n} stroke="currentColor" strokeWidth="1.6" />
            <text data-name={n} textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              {n}
            </text>
          </g>
        ))}
        <circle cx="43" cy="43" r="3" fill="#f0e9df" />
      </svg>
      {tools}
    </div>
  )
}
function readGuide() {
  const data = document.getElementById('fold-design')?.textContent
  if (!data) return {}
  try {
    return { saved: decodeSnapshot(data) }
  } catch {
    return { damaged: true }
  }
}
function demoInput(study: Study) {
  if (study === 'cradle')
    return { settings: cradleSettings, id: 5, dims: cradleDims, angles: cradleAngles }
  const raw = readModel('wedge.obj', new TextEncoder().encode(wedgeFile).buffer)
  return {
    settings: wedgeSettings,
    id: 6,
    dims: [95, 64, 38] as V,
    angles: zero,
    input: { name: 'wedge.obj', raw },
  }
}
function App() {
  const [{ saved, damaged }] = useState(readGuide)
  const [example] = useState(() => {
    const id = new URLSearchParams(window.location?.search).get('example')
    return !saved && (id === 'cradle' || id === 'wedge') ? demoInput(id) : undefined
  })
  const seed = saved ?? example
  const selectPrintable = useRef(!!example)
  const restoring = useRef(!!saved)
  const [guideError, failGuide] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, dismiss] = useState(damaged)

  const [s, settings] = useState({ ...initial, ...seed?.settings }),
    [id, choose] = useState(seed?.id ?? 0),
    [dims, dimension] = useState<V>(seed?.dims ?? [95, 64, 38])
  const [angles, orient] = useState<V>(seed?.angles ?? zero),
    [scale, resize] = useState(saved?.scale ?? 1),
    [input, imported] = useState<ModelFile | undefined>(seed?.input)
  const [job, result] = useState<SolvedJob | undefined>(saved?.job),
    [error, problem] = useState(''),
    [busy, wait] = useState(!saved)
  const [separation, separate] = useState(76)
  const [playing, play] = useState(false),
    [view, mode] = useState(0),
    [show, toggle] = useState(true)
  const [index, select] = useState(saved?.index ?? 0),
    [selected, highlight] = useState(-1),
    [iso, isolate] = useState(false)
  const [modal, open] = useState<Modal>(),
    [wide, expand] = useState(false),
    [edit, drawer] = useState(false)
  const [loadError, invalid] = useState(''),
    [reading, read] = useState(false),
    [drop, drag] = useState(false)
  const [camera, look] = useState('Home')
  const command = useRef<(v: string) => void>(() => {}),
    file = useRef<HTMLInputElement>(null),
    reader = useRef<Worker>()
  const obj = useMemo(() => makeObject(id, dims, input?.raw), [id, dims, input])
  const r = job?.results[index],
    name = id === 6 ? input!.name : catalog[id],
    valid = r && !busy && !error
  async function exportGuide() {
    if (!valid || !job || saving) return
    setSaving(true)
    failGuide('')
    try {
      const design: Snapshot = { settings: s, id, dims, angles, scale, input, index, job }
      download(await saveGuide(design), 'html')
    } catch {
      failGuide(
        'The guide needs the standalone Fold.html build. Open that file or rebuild the app and try again.',
      )
    } finally {
      setSaving(false)
    }
  }
  function patch(changes: Partial<Settings>) {
    settings((prev) => {
      const next = { ...prev, ...changes }
      if (next.cradle) next.lift = Math.max(next.lift, minLift(next))
      return next
    })
  }
  function change(i: number) {
    choose(i)
    orient(zero)
    resize(1)
    toggle(true)
    look('Home')
    if (i === 6 && !input) choose(0)
  }
  function pick(i: number) {
    play(false)
    highlight((prev) => (i === prev ? -1 : i))
    isolate(false)
  }
  const plan = useMemo(() => (r ? makeGuide(r.blank) : undefined), [r])
  const [guiding, guideMode] = useState(!!saved)
  const [speed, rate] = useState(1)
  const [traces, trace] = useState(true)
  const [reduced, setReduced] = useState(false)
  const endpoint = useRef(1)
  const [revision, seeked] = useState(0)
  const [time, scrub] = useState(0)
  const motion = plan && guiding ? guidePose(plan, time * plan.duration, reduced) : undefined
  const cue = motion && plan?.steps[motion.index]
  const complete = guiding && time >= 1
  const selectedStep =
    plan && selected >= 0 ? plan.steps.findIndex((step) => step.face === selected) : -1
  const chapter = motion && plan ? plan.chapters.filter((n) => n <= motion.index).length - 1 : -1
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    update()
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])
  function leaveGuide() {
    play(false)
    scrub(0)
    guideMode(false)
    isolate(false)
    highlight(-1)
  }
  function locate(t: number, auto = false, stop = 1) {
    if (!valid || !plan) return
    setGuideView()
    endpoint.current = stop
    seeked((n) => n + 1)
    play(auto)
    scrub(Math.min(1, Math.max(0, t)))
  }
  function setGuideView() {
    if (view === 2) mode(1)
    if (!guiding || view === 2) {
      look('Home')
      if (view !== 2) command.current('Home')
    }
    open(undefined)
    drawer(false)
    if (!guiding) expand(false)
    guideMode(true)
    highlight(-1)
    isolate(false)
  }
  function playStep(i: number, continuous = false) {
    if (!plan) return
    const step = plan.steps[Math.min(plan.steps.length - 1, Math.max(0, i))]
    locate(
      (step.start + 0.001) / plan.duration,
      true,
      continuous ? 1 : Math.min(1, (step.end - (step.part === 5 ? 0 : 1)) / plan.duration),
    )
  }
  function start() {
    if (playing) {
      play(false)
      return
    }
    locate(!guiding || complete ? 0 : time, true)
  }
  useEffect(() => {
    if (!playing || !plan) return
    let last = performance.now(),
      at = time,
      raf: number
    const tick = (now: number) => {
      at += (Math.min(160, now - last) * speed) / plan.duration
      last = now
      scrub(Math.min(at, endpoint.current))
      if (at < endpoint.current) raf = requestAnimationFrame(tick)
      else play(false)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, plan, speed, revision])
  function changeView(i: number) {
    mode(i)
    if (i === 2) {
      play(false)
      expand(false)
    }
  }
  function openStudy(study: Study | 'camera') {
    if (study === 'camera') {
      reset()
      return
    }
    const next = demoInput(study)
    leaveGuide()
    drawer(false)
    expand(false)
    mode(0)
    open(undefined)
    if (next.input) imported(next.input)
    choose(next.id)
    dimension(next.dims)
    orient(next.angles)
    resize(1)
    separate(82)
    toggle(true)
    look('Home')
    command.current('Home')
    selectPrintable.current = true
    settings({ ...next.settings })
  }
  function reset() {
    leaveGuide()
    drawer(false)
    expand(false)
    change(0)
    dimension([95, 64, 38])
    settings(initial)

    mode(0)
    open(undefined)
    command.current('Home')
  }
  useEffect(() => {
    if (modal) play(false)
  }, [modal])
  useEffect(() => () => release(obj.group), [obj])
  useEffect(() => {
    // A saved guide includes the exact solved blank and candidate order.
    // Only edits to the design should launch the solver again.
    if (restoring.current) {
      restoring.current = false
      return
    }
    leaveGuide()
    const forPrint = selectPrintable.current
    selectPrintable.current = false
    let live = true
    wait(true)
    problem('')
    let worker: Worker
    try {
      worker = new Solver()
    } catch {
      wait(false)
      result(undefined)
      problem(
        'This browser blocks local workers. Open the downloaded file in a current desktop browser.',
      )
      return
    }
    worker.onmessage = ({ data }) => {
      if (!live) return
      wait(false)
      worker.terminate()
      if (data.error) {
        problem(data.error)
        result(undefined)
        return
      }
      select(forPrint ? Math.max(0, printableCandidate(data.results)) : 0)
      result(data)
    }
    worker.onerror = () => {
      if (live) {
        problem('Could not start the geometry worker. Reload in a current browser.')
        wait(false)
        result(undefined)
      }
    }
    worker.postMessage({ settings: s, angles, scale, raw: obj.raw })
    return () => {
      live = false
      worker.terminate()
    }
  }, [obj, s, angles, scale])
  useEffect(() => () => reader.current?.terminate(), [])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (modal) return
      if (e.key === 'Escape') {
        if (guiding && !iso && selected < 0) leaveGuide()
        isolate(false)
        highlight(-1)
        drawer(false)
        expand(false)
      }
      if (
        e.code === 'Space' &&
        view !== 2 &&
        r &&
        !['INPUT', 'BUTTON', 'SELECT', 'PATH'].includes((e.target as HTMLElement).tagName.toUpperCase())
      ) {
        e.preventDefault()
        start()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  async function load(f: File) {
    open('Import model')
    invalid('')
    read(true)
    reader.current?.terminate()
    if (f.size > 16 * 1024 * 1024) {
      invalid('Choose a model below 16 MB.')
      read(false)
      return
    }
    let w: Worker
    try {
      w = reader.current = new Solver()
    } catch {
      read(false)
      invalid('The file reader could not start. Enable workers in this browser.')
      return
    }
    w.onmessage = ({ data }) => {
      read(false)
      w.terminate()
      if (data.error) {
        invalid(data.error)
        return
      }
      imported({ name: f.name, raw: data.raw })
      choose(6)
      orient(zero)
      resize(1)
      toggle(true)
      open('Object')
      drawer(false)
      look('Home')
    }
    w.onerror = () => {
      read(false)
      invalid('Import failed. Check the model and try again.')
    }
    try {
      const bytes = await f.arrayBuffer()
      w.postMessage({ file: f.name, bytes }, [bytes])
    } catch {
      invalid('Cannot read that file.')
      read(false)
      w.terminate()
    }
  }
  const fixedSize = id >= 3 && id < 6,
    rangeStyle = (pct: number) => ({ '--progress': pct + '%' }) as React.CSSProperties
  const sizes = job?.size.map(mm).join(' × ')
  const setDim = (i: number, v: number) => dimension(dims.map((x, j) => (i === j ? v : x)) as V)
  const objectOptions = (
    <>
      {[...catalog, ...(input ? [input.name] : [])].map((c, i) => (
        <option key={i} value={i}>
          {c}
        </option>
      ))}
    </>
  )
  const join = s.tabs ? (s.glue ? 2 : 0) : 1
  const controls = (
    <>
      <div className="object-heading">
        <div className="row">
          <span className="eyebrow">
            Object <em>{String(id + 1).padStart(2, '0')}</em> /{' '}
            {String(catalog.length + (input ? 1 : 0)).padStart(2, '0')}
          </span>
          <div className="pair">
            <Tool
              name="left"
              title="Previous object"
              click={() =>
                change((id + catalog.length + (input ? 1 : 0) - 1) % (catalog.length + (input ? 1 : 0)))
              }
            />
            <Tool
              name="right"
              title="Next object"
              click={() => change((id + 1) % (catalog.length + (input ? 1 : 0)))}
            />
          </div>
        </div>
        <label className="model">
          <span className={id === 6 ? 'filename' : ''}>{name}</span>
          <select
            aria-label="Object"
            value={id}
            onChange={(e) => {
              const n = +e.target.value
              change(n)
              if (n >= 3) open('Object')
            }}
          >
            {objectOptions}
          </select>
          <Icon name="down" size={21} />
        </label>
        <button className="dimensions" onClick={() => open('Object')}>
          <Icon name="rotate" size={17} />
          {sizes ? sizes + ' mm' : 'Adjust object'}
          <Icon name="open" size={13} />
        </button>
      </div>
      <section className="design-options">
        <Item label="Material">
          <label className="selectLight">
            <i className={'swatch stock' + s.stock} />
            <select
              aria-label="Material"
              value={s.stock}
              onChange={(e) => {
                const stock = +e.target.value
                patch({ stock, t: [0.8, 1.2, 1.5][stock] })
              }}
            >
              {stocks.map((x, i) => (
                <option value={i} key={x}>
                  {x}
                </option>
              ))}
            </select>
            <Icon name="down" size={14} />
          </label>
        </Item>
        <Item label="Thickness">
          <Numeric label="Thickness" min={0.3} max={2} value={s.t} change={(t) => patch({ t })} />
        </Item>
        <div className="clearance">
          <Item label="Clearance">
            <Numeric
              label="Side clearance"
              value={s.gap}
              min={1}
              max={20}
              change={(gap) => patch({ gap })}
            />
          </Item>
          <input
            style={rangeStyle((s.gap - 1) / 0.19)}
            type="range"
            aria-label="Clearance"
            min={1}
            max={20}
            step={0.5}
            value={s.gap}
            onChange={(e) => patch({ gap: +e.target.value })}
          />
        </div>
        <Item label="Support">
          <Choice
            labels={['Floor', 'Cradle']}
            active={Number(s.cradle)}
            set={(v) => {
              if (v && !s.cradle) {
                separate(76)
                toggle(true)
              }
              patch({ cradle: !!v })
            }}
          />
        </Item>
        {s.cradle && (
          <>
            <Item label="Cradle lift">
              <button
                className="ribOpen"
                disabled={!valid || !r.blank.cradle}
                onClick={() => open('Rib profiles')}
              >
                Profiles <Icon name="open" size={14} />
              </button>
              <Numeric
                label="Cradle lift"
                min={minLift(s)}
                max={40}
                step={0.5}
                value={s.lift}
                change={(lift) => patch({ lift })}
              />
            </Item>
          </>
        )}
        <Item label="Reinforcement">
          <Choice
            labels={['Light', 'Standard', 'High']}
            active={s.reinforce}
            set={(reinforce) => patch({ reinforce })}
          />
        </Item>
        <Item label="Joining">
          <label className="selectLight">
            <select
              aria-label="Joining"
              value={join}
              onChange={(e) => patch({ tabs: +e.target.value !== 1, glue: +e.target.value !== 0 })}
            >
              <option value="0">Locking tabs</option>
              <option value="1">Glue only</option>
              <option value="2">Either</option>
            </select>
            <Icon name="down" size={14} />
          </label>
        </Item>
        <button className="advanced" onClick={() => open('Fabrication settings')}>
          <Icon name="adjust" size={17} />
          Advanced settings
          <Icon name="right" size={14} />
        </button>
      </section>
      <button className="compare" onClick={() => open('Compare designs')} disabled={!valid}>
        Compare designs <Icon name="arrow" size={18} />
      </button>
    </>
  )
  const guidePanel = plan && motion && r && cue && (
    <div className="guidePanel">
      <button className="backDesign" onClick={leaveGuide}>
        <Icon name="left" size={16} />
        Back to design
      </button>
      <div className="eyebrow">
        {complete ? (
          'Assembly complete'
        ) : cue.direction === 'Insert' ? (
          'Rib ' + (motion.index - r.folds + 1) + ' / 4'
        ) : cue.direction === 'Load' ? (
          'Final step'
        ) : (
          <>
            Fold <em>{String(motion.index + 1).padStart(2, '0')}</em> /{' '}
            {String(r.folds).padStart(2, '0')}
          </>
        )}
      </div>
      <h2>{complete ? 'Test the fit' : cue.title}</h2>
      <p aria-live="polite">
        {complete
          ? 'Check the gaps and joints with a dummy object before using the insert.'
          : cue.detail}
      </p>
      {cue.face >= 0 && (
        <div className="spec">
          <span>{r.blank.faces[cue.face].id}</span>
          <span>
            {cue.direction === 'Insert'
              ? cue.rail >= -3
                ? 'Slots up'
                : 'Slots down'
              : cue.direction + ' · 90°'}
          </span>
        </div>
      )}
      <button
        className="map"
        aria-label={view === 1 ? 'Show 3D view' : 'Show this crease in Split'}
        onClick={() => changeView(view === 1 ? 0 : 1)}
      >
        <Net r={r} selected={cue.face} mini />
        <Icon name="open" size={16} />
      </button>
      <button className="replay" onClick={() => playStep(motion.index)}>
        <Icon name="reset" size={15} />
        Replay step
      </button>
    </div>
  )
  const status = error ? 'Check constraints' : busy ? 'Calculating…' : 'Geometry checked'
  const showReport = () => open('Design report')
  const toolset = (
    <>
      <div className="corner">
        <label className="selectLight view-select">
          <Icon name="cube" size={17} />
          <select
            value={camera}
            aria-label="Camera view"
            onChange={(e) => {
              look(e.target.value)
              command.current(e.target.value)
            }}
          >
            <option value="Home">Axonometric</option>
            <option>Top</option>
            <option>Front</option>
            <option>Right</option>
          </select>
          <Icon name="down" size={14} />
        </label>
      </div>
      <div className="tools">
        {!guiding && view === 0 && (
          <Tool
            name="sweep"
            title={traces ? 'Hide crease paths' : 'Show crease paths'}
            active={traces}
            click={() => trace(!traces)}
          />
        )}{' '}
        {!guiding && (
          <Tool
            name={show ? 'eye' : 'hide'}
            click={() => {
              toggle(!show)
              isolate(false)
            }}
            title={show ? 'Hide object' : 'Show object'}
          />
        )}
        <Tool
          name="reset"
          title="Reset view"
          click={() => {
            look('Home')
            command.current('Home')
          }}
        />
        <Tool
          name={wide ? 'collapse' : 'expand'}
          title={wide ? (guiding ? 'Show instructions' : 'Show settings') : 'Expand workspace'}
          click={() => {
            expand(!wide)
          }}
        />
      </div>
      {r?.blank.cradle && !guiding && !iso && show && (
        <div className="fitLift">
          <button onClick={() => separate(separation ? 0 : 100)}>
            {separation ? 'Seat' : 'Lift'} object
          </button>
          <input
            type="range"
            aria-label="Separate object from cradle"
            aria-valuetext={separation ? separation + '% lifted' : 'Seated'}
            min="0"
            max="100"
            value={separation}
            style={rangeStyle(separation)}
            onChange={(e) => separate(+e.target.value)}
          />
        </div>
      )}
      <div className="zoom">
        <Tool name="plus" title="Zoom in" click={() => command.current('+')} />
        <Tool name="minus" title="Zoom out" click={() => command.current('-')} />
      </div>
    </>
  )
  return (
    <div
      className={
        'studio ' +
        (r?.blank.cradle ? 'cradled ' : '') +
        (guiding ? 'guided ' : '') +
        (wide ? 'wide ' : '') +
        (edit ? 'drawer ' : '')
      }
      onDragOver={(e) => {
        e.preventDefault()
        drag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) drag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        drag(false)
        if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0])
      }}
    >
      <header>
        <div className="mast">
          <button
            className="brand"
            aria-label="Fold design"
            onClick={() => {
              leaveGuide()
              expand(false)
              mode(0)
            }}
          >
            <Identity />
          </button>
          <button className="samples" onClick={() => open('Examples')}>
            Examples <Icon name="down" size={14} />
          </button>
        </div>
        <nav>
          {views.map((v, i) => (
            <button key={v} aria-pressed={view === i} onClick={() => changeView(i)}>
              <Icon name={viewIcons[i]} size={17} />
              {v}
            </button>
          ))}
        </nav>
        <div className="actions">
          <Tool name="help" click={() => open('Using Fold')} title="About Fold" />
          <button
            className="import"
            onClick={() => {
              invalid('')
              open('Import model')
            }}
          >
            <Icon name="import" />
            Import
          </button>
          <button
            className="primary"
            disabled={!valid}
            onClick={() => {
              failGuide('')
              open('Export')
            }}
          >
            Export
            <Icon name="export" size={16} />
          </button>
        </div>
      </header>
      <div className="work">
        {notice && (
          <div className="notice" role="alert">
            This guide could not be read. Showing the default camera.{' '}
            <button onClick={() => dismiss(false)}>Dismiss</button>
          </div>
        )}
        {edit && <button className="scrim" aria-label="Close settings" onClick={() => drawer(false)} />}
        <aside>
          <div className="row smallhead">
            <h2>Design</h2>
            <Tool title="Close settings" name="close" click={() => drawer(false)} />
          </div>
          {guiding && guidePanel ? guidePanel : controls}
        </aside>
        <main className={'v' + view}>
          {!guiding && (
            <button
              className="mobileEdit"
              aria-label={'Edit design for ' + name}
              onClick={() => drawer(true)}
            >
              <span>{name}</span>
              <small>
                <Icon name="adjust" size={14} />
                Edit design
              </small>
            </button>
          )}
          {r && job ? (
            <>
              <div className="views">
                {view !== 2 && (
                  <Viewer
                    pick={pick}
                    command={command}
                    state={{
                      r,
                      obj,
                      time: r.blank.lock ? 0.66 : 0.91,
                      angles,
                      scale,
                      stock: s.stock,
                      show: guiding ? true : show,
                      selected,
                      iso,
                      offset: job.offset,
                      size: job.size,
                      separation:
                        !guiding && r.blank.cradle
                          ? separation *
                            0.01 *
                            (Math.max(...r.blank.rails.map((a) => a.h)) + 0.3 * Math.max(...job.size))
                          : 0,
                      guide: motion,
                      traces: traces && view === 0,
                    }}
                    tools={toolset}
                  />
                )}
                {view !== 0 && (
                  <div className="pattern" onClick={() => pick(-1)}>
                    <Net r={r} pick={pick} selected={selected >= 0 ? selected : motion?.active} />
                    <div className="legend">
                      <span>Cut</span>
                      <span>Valley</span>
                      {r.blank.lock && <span>Mountain</span>}
                    </div>
                  </div>
                )}
              </div>
              {selected >= 0 && r.blank.faces[selected] && (
                <div className="selection">
                  <strong>{r.blank.faces[selected].id}</strong>
                  {selectedStep >= 0 && (
                    <button onClick={() => playStep(selectedStep)}>
                      <Icon name="play" size={13} />
                      {r.blank.faces[selected].part === 6 ? 'Place rib' : 'Play crease'}
                    </button>
                  )}
                  {view !== 2 && (
                    <button onClick={() => isolate(!iso)}>{iso ? 'Show all' : 'Isolate'}</button>
                  )}
                  <Tool title="Deselect panel" name="close" click={() => pick(-1)} />
                </div>
              )}
            </>
          ) : (
            <div className="empty" role="status">
              {error ? (
                <>
                  <h2>Check the design</h2>
                  <p>{error}</p>
                  <button className="primary" onClick={() => open('Fabrication settings')}>
                    Adjust settings
                  </button>
                  {s.cradle && <button onClick={() => patch({ cradle: false })}>Use flat floor</button>}
                  <button onClick={() => open('Object')}>Edit object</button>
                  <button onClick={reset}>Reset design</button>
                </>
              ) : (
                <p>Analysing geometry…</p>
              )}
            </div>
          )}
        </main>
        {r && (
          <div className="readout">
            {!guiding ? (
              <>
                <button className="check" onClick={showReport}>
                  <Icon name={error ? 'info' : busy ? 'reset' : 'check'} size={15} />
                  {status}
                </button>
                <button className="metrics" onClick={showReport}>
                  <span>
                    Blank{' '}
                    <b>
                      {mm(r.blank.box.w)} × {mm(r.blank.box.h)} mm
                    </b>
                  </span>
                  <span>
                    Sheet use <b>{mm((100 * r.blank.area) / (s.sheet[0] * s.sheet[1]))}%</b>
                  </span>
                  <span>
                    <b>{r.blank.holes.length + 1 + (r.blank.cradle?.ribs.length ?? 0)}</b> cuts
                  </span>
                  <span>
                    <b>{r.folds}</b> folds
                  </span>
                  <Icon name="open" size={13} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    expand(false)
                    leaveGuide()
                  }}
                  className="mobileBack"
                >
                  <Icon name="left" size={16} />
                  Design
                </button>
                <button className="instruction" onClick={() => open('Assembly')}>
                  <Icon name="info" size={15} />
                  Assembly instructions
                </button>
                <button
                  className="inline"
                  onClick={() => rate(speed === 1 ? 1.5 : speed === 1.5 ? 2 : speed === 2 ? 0.5 : 1)}
                  aria-label="Change playback speed"
                >
                  {speed}× speed
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {plan && r && (
        <footer>
          <div className="transport">
            <button
              className="play"
              disabled={!valid}
              aria-label={playing ? 'Pause' : 'Play assembly'}
              onClick={start}
            >
              <span>
                <Icon name={playing ? 'pause' : complete ? 'reset' : 'play'} size={20} />
              </span>
              {playing ? 'Pause' : complete ? 'Replay' : guiding && time > 0 ? 'Continue' : 'Play folds'}
            </button>
            <div className="pair">
              <Tool name="back" click={() => locate(0)} title="Unfold completely" />
              <Tool
                name="left"
                title="Previous fold"
                click={() => (motion && motion.index > 0 ? playStep(motion.index - 1) : locate(0))}
              />
              <Tool
                name="right"
                title="Next fold"
                click={() =>
                  playStep(!motion ? 0 : motion.progress < 0.05 ? motion.index : motion.index + 1)
                }
              />
            </div>
          </div>
          <div className="sequence">
            <div className="chapters">
              {plan.chapters.map((n, i) => (
                <button
                  className={chapter === i ? 'current' : ''}
                  key={n}
                  onClick={() => playStep(n, true)}
                  disabled={!valid}
                  aria-current={chapter === i ? 'step' : undefined}
                >
                  <small>{'0' + (i + 1)}</small>
                  <span>{plan.steps[n].title}</span>
                </button>
              ))}
            </div>
            <div className="track">
              <input
                type="range"
                aria-label="Assembly progress"
                disabled={!valid}
                aria-valuetext={(cue?.title || 'Flat sheet') + ', ' + Math.round(time * 100) + '%'}
                style={rangeStyle(time * 100)}
                min="0"
                max="10000"
                value={Math.round(time * 10000)}
                onChange={(e) => locate(+e.target.value / 10000)}
              />
              {plan.steps.map((s, i) => (
                <i
                  key={i}
                  className={
                    (time > s.start / plan.duration ? 'past ' : '') +
                    (plan.chapters.includes(i) ? 'major' : '')
                  }
                  style={{ left: (100 * s.start) / plan.duration + '%' }}
                />
              ))}
            </div>
          </div>
          <output aria-live="off">{Math.round(time * 100)}%</output>
        </footer>
      )}
      {drop && <div className="drop">Drop an STL or OBJ here</div>}
      {modal && (
        <Dialog name={modal} close={() => open(undefined)}>
          {modal === 'Examples' && <Examples choose={openStudy} about={() => open('Using Fold')} />}
          {modal === 'Import model' && (
            <>
              <p>
                Open a local STL or OBJ. Coordinates start in millimetres, with Z pointing up. Files stay
                on this device.
              </p>
              <input
                ref={file}
                hidden
                type="file"
                accept=".stl,.obj"
                onChange={(e) => {
                  if (e.target.files?.length) load(e.target.files[0])
                  e.target.value = ''
                }}
              />
              <button disabled={reading} className="openFile" onClick={() => file.current?.click()}>
                <Icon name="import" size={30} />
                {reading ? 'Reading mesh…' : 'Choose or drop a model'}
                <small>16 MB maximum · 100,000 triangles</small>
              </button>
              <p>
                Use a solid with triangulated faces. Fold checks its extent, but cannot repair holes or
                verify watertightness.
              </p>
              {loadError && <p role="alert">{loadError}</p>}
            </>
          )}
          {modal === 'Object' && (
            <>
              <label className="dropdown">
                <Icon name="cube" />
                <select aria-label="Choose model" value={id} onChange={(e) => change(+e.target.value)}>
                  {objectOptions}
                </select>
                <Icon name="down" />
              </label>
              {fixedSize ? (
                ['Width', 'Depth', 'Height'].map((l, i) => (
                  <Item label={l} key={i}>
                    <Numeric label={l} value={dims[i]} min={2} max={800} change={(v) => setDim(i, v)} />
                  </Item>
                ))
              ) : (
                <Item label="Scale factor">
                  <Numeric
                    value={scale}
                    label="Scale factor"
                    min={0.0001}
                    max={10000}
                    unit="×"
                    step={0.01}
                    change={resize}
                  />
                </Item>
              )}
              <h3>Orientation</h3>
              {angles.map((a, i) => (
                <Item key={i} label={['X axis', 'Y axis', 'Z axis'][i]}>
                  <button
                    onClick={() => orient(angles.map((z, k) => (k === i ? (z + 90) % 360 : z)) as V)}
                  >
                    +90°
                  </button>
                  <Numeric
                    value={a}
                    label={'Rotate ' + 'XYZ'[i]}
                    min={-360}
                    max={360}
                    step={1}
                    unit="°"
                    change={(v) => orient(angles.map((z, k) => (k === i ? v : z)) as V)}
                  />
                </Item>
              ))}
              <p>
                {sizes && 'Oriented size ' + sizes + ' mm. '}Place the most stable face down.{' '}
                {s.cradle
                  ? 'The cradle adapts to the rotated underside.'
                  : 'The object rests directly on the floor.'}
              </p>
            </>
          )}
          {modal === 'Fabrication settings' && (
            <>
              {s.sheet.map((v, i) => (
                <Item key={i} label={'Sheet ' + (i ? 'height' : 'width')}>
                  <Numeric
                    label={'Sheet ' + (i ? 'height' : 'width')}
                    min={60}
                    value={v}
                    max={2500}
                    step={1}
                    change={(x) => patch({ sheet: i ? [s.sheet[0], x] : [x, s.sheet[1]] })}
                  />
                </Item>
              ))}
              <Item label="Cut tolerance">
                <Numeric
                  value={s.tol}
                  label="Cut tolerance"
                  min={0.05}
                  max={1}
                  step={0.05}
                  change={(tol) => patch({ tol })}
                />
              </Item>
              <Item label="Fold margin">
                <Numeric
                  value={s.score}
                  label="Fold margin"
                  min={0}
                  max={3}
                  step={0.05}
                  change={(score) => patch({ score })}
                />
              </Item>
              <p>
                Side clearance includes an extra cut and fold allowance. Set the cutter kerf separately
                in your machine software.
              </p>
              <h3>Sensitive region</h3>
              <Item label="Extra space on">
                <select
                  aria-label="Sensitive side"
                  value={s.zone}
                  onChange={(e) => patch({ zone: +e.target.value })}
                >
                  {['None', 'Right (+X)', 'Back (+Y)', 'Left (−X)', 'Front (−Y)'].map((n, i) => (
                    <option key={n} value={i - 1}>
                      {n}
                    </option>
                  ))}
                </select>
              </Item>
              {s.zone >= 0 && (
                <Item label="Additional clearance">
                  <Numeric
                    value={s.extra}
                    min={1}
                    max={40}
                    label="Additional clearance"
                    change={(extra) => patch({ extra })}
                  />
                </Item>
              )}
              <p>Protect one side of the oriented object. This moves the surrounding rails outwards.</p>
              <h3>Optimise for</h3>
              <Choice labels={flags} active={s.priority} set={(priority) => patch({ priority })} />
            </>
          )}
          {(modal === 'Object' || modal === 'Fabrication settings') && (
            <>
              {error && <p role="alert">{error}</p>}
              <div className="row end">
                <button onClick={reset}>Reset design</button>
                <button className="primary" onClick={() => open(undefined)}>
                  Done
                </button>
              </div>
            </>
          )}
          {modal === 'Compare designs' && (
            <>
              <p>
                Choose a priority. The best feasible candidate appears first, followed by distinct
                alternatives.
              </p>
              <Choice labels={flags} active={s.priority} set={(priority) => patch({ priority })} />
              {job?.results.map((v, i) => (
                <button
                  disabled={busy}
                  key={i}
                  className={'variant ' + (i === index ? 'selected' : '')}
                  onClick={() => {
                    leaveGuide()
                    select(i)
                    open(undefined)
                    drawer(false)
                  }}
                >
                  <Net mini r={v} />
                  <div>
                    <strong>
                      {i + 1} {v.blank.rails.length} rails ·{' '}
                      {v.blank.lock ? 'Locking tabs' : 'Glue feet'}
                    </strong>
                    <small>
                      {mm(v.blank.area / 100)} cm² / {v.folds} folds / {mm(v.coverage * 100)}% coverage
                    </small>
                    <div className="bar">
                      <i style={{ width: v.coverage * 100 + '%' }} />
                    </div>
                  </div>
                  <Icon name={i === index ? 'check' : 'right'} />
                </button>
              ))}
              <p>
                Coverage estimates the fraction of the perimeter protected up to the object’s full
                height. The bar shows this fraction.
              </p>
            </>
          )}
          {modal === 'Rib profiles' && r?.blank.cradle && (
            <Profiles
              cradle={r.blank.cradle}
              onPick={(i) => {
                open(undefined)
                drawer(false)
                leaveGuide()
                highlight(r.blank.faces.length - 4 + i)
                separate(85)
                toggle(true)
                if (view === 2) mode(1)
                command.current('Home')
                look('Home')
              }}
            />
          )}
          {modal === 'Design report' && r && (
            <>
              <Item label="Material area">{mm(r.blank.area / 100)} cm²</Item>
              <Item label="Unused sheet">{mm(r.waste / 100)} cm²</Item>
              <Item label="Minimum side gap">{r.clearance.toFixed(2)} mm</Item>
              {r.blank.cradle ? (
                <>
                  <Item label="Near-contact edge">{mm(r.blank.cradle.contact)} mm</Item>
                  <Item label="Cradle area">{mm(r.blank.cradle.area / 100)} cm²</Item>
                  <Item label="Object lift">{r.blank.cradle.lift} mm</Item>
                  <button className="ribOpen" onClick={() => open('Rib profiles')}>
                    View rib profiles <Icon name="open" size={14} />
                  </button>
                </>
              ) : (
                <Item label="Near-contact footprint">{mm(100 * r.contact)}%</Item>
              )}
              <Item label="Wall coverage">{mm(100 * r.coverage)}%</Item>
              <Item label="Rail volume / stock area">{r.efficiency.toFixed(2)} mm</Item>
              <Item label="Cut contours / segments">
                {r.blank.holes.length + 1 + (r.blank.cradle?.ribs.length ?? 0)} / {r.blank.cuts.length}
              </Item>
              <Item label="Assembly effort">{mm(r.complexity)} points</Item>
              <p>
                Effort counts folds plus 1.6 per floor slot or 3 per glued rail.{' '}
                {r.blank.cradle
                  ? 'Each cradle joint adds 2. Near-contact sums the projected rib lengths within 0.5 mm of the mesh.'
                  : 'Near-contact samples the lowest 0.5 mm against the convex footprint.'}{' '}
                Rail volume is a geometric efficiency estimate.
              </p>
              <p>
                Checks cover sheet fit, flat overlaps and sampled panel crossings.{' '}
                {r.blank.cradle ? 'The grid is free-standing. Check for sliding and rocking. ' : ''}{' '}
                Material flex, tab retention, stability and impact protection are untested.
              </p>
            </>
          )}
          {modal === 'Export' && r && (
            <>
              <p>
                {stocks[s.stock]} · {s.t} mm · {r.blank.lock ? 'Locking tabs' : 'Glue feet'}
                <br />
                Blank {mm(r.blank.box.w)} × {mm(r.blank.box.h)} mm{' '}
                {r.rotated ? ' · Rotate on stock' : ''}
                {r.blank.cradle && (
                  <>
                    <br />
                    Tray + 4 ribs · PDF includes placement marks. SVG contains only cutting and scoring
                    paths.
                  </>
                )}
              </p>
              {['A4 tiled PDF', 'Full-size PDF', 'Cutting SVG'].map((n, i) => (
                <button
                  key={n}
                  className="file"
                  onClick={() =>
                    i === 2 ? download(toSvg(r), 'svg') : download(toPdf(r, s, !i), 'pdf')
                  }
                >
                  <Icon name={i === 2 ? 'cut' : 'sheet'} size={22} />
                  <div>
                    <strong>{n}</strong>
                    <small>
                      {
                        [
                          '10 mm overlap · assembly guide',
                          'One pattern sheet · assembly guide',
                          'Millimetres · separate cut and score paths',
                        ][i]
                      }
                    </small>
                  </div>
                  <Icon name="export" />
                </button>
              ))}
              <p className="printNote">
                Print at actual size and measure the 50 mm reference. Screen checks cannot confirm
                physical fit. Test the folds and joints on scrap first.
              </p>
              <button className="file exportGuide" disabled={!valid || saving} onClick={exportGuide}>
                <Icon name="play" size={22} />
                <div>
                  <strong>{saving ? 'Preparing guide…' : 'Animated guide'}</strong>
                  <small>
                    Offline HTML · includes the {id === 6 ? 'imported mesh' : 'object'} and exact pattern
                  </small>
                </div>
                <Icon name="export" />
              </button>
              {guideError && <p role="alert">{guideError}</p>}
              <button className="primary" disabled={!valid} onClick={() => locate(0, true)}>
                <Icon name="play" />
                Play fold guide
              </button>
              <button className="textlink helpSteps" onClick={() => open('Assembly')}>
                View assembly steps <Icon name="right" size={14} />
              </button>
            </>
          )}
          {modal === 'Assembly' && r && (
            <>
              <h3>On the printed template</h3>
              <ol>
                {instructions(r).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
              <h3>Play from a stage</h3>
              {plan?.chapters.map((n, i) => (
                <button className="step" key={n} onClick={() => playStep(n, true)}>
                  <span>
                    {i + 1} · {plan.steps[n].title}
                  </span>
                  <Icon name="play" size={14} />
                </button>
              ))}
            </>
          )}
          {modal === 'Using Fold' && (
            <>
              <p>
                Fold designs an open-top insert around a solid. Pick an example or import a mesh, set
                your stock and choose a design to cut.
              </p>
              <p>
                Drag to orbit, pinch or scroll to zoom. Select a panel in Split and choose Play crease to
                watch just that fold. Choose Cradle for four interlocking supports. Lift the object to
                inspect the fit.
              </p>
              <p>
                Space plays and pauses. With the model focused, arrow keys rotate, + and − zoom, and Home
                resets the view.
              </p>
              <p>
                Export an animated guide to reopen the exact design offline. Load the object after
                closing the rails and seating any loose ribs. This prototype does not secure a payload or
                predict impact resistance.
              </p>
              <div className="foldCredits">
                <a href="https://vai.is-a.dev/" target="_blank" rel="noreferrer">
                  Vai Krishnan <Icon name="open" size={14} />
                </a>
                <a href="https://github.com/krishnuni/Fold" target="_blank" rel="noreferrer">
                  Source &amp; docs <Icon name="open" size={14} />
                </a>
              </div>
              <button className="textlink" onClick={reset}>
                Reset to studio camera
              </button>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
ReactDOM.createRoot(document.getElementById('root')!).render(<App />)
