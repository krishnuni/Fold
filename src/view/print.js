import { pose } from '../engine/fold.ts'
import * as T from '../vendor/three.js'

// Project the endpoints of the moving edges using the current 3D camera.
export function layers(el) {
  const back = document.createElement('canvas'),
    front = document.createElement('canvas')
  back.className = 'sweep'
  front.className = 'annotation'
  el.append(back)
  el.append(front)
  let sheet, history, arcBlank, arcFace, arcPoints
  function paint(state, camera, points) {
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(devicePixelRatio, 2)
    const matrix = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    function project(p) {
      const v = new T.Vector3(...p).applyMatrix4(matrix)
      return [(1 + v.x) * w * 0.5, (1 - v.y) * h * 0.5]
    }
    function context(c) {
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr)
        c.height = Math.round(h * dpr)
      }
      const g = c.getContext('2d')
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, w, h)
      g.lineJoin = 'round'
      g.lineCap = 'round'
      return g
    }
    const bg = context(back),
      ink = context(front)
    const b = state.r.blank
    if (state.iso) return
    if (!state.guide) {
      if (state.traces === false || state.selected >= 0) return
      if (sheet !== b) {
        sheet = b
        history = Array.from({ length: 22 }, (_, k) => pose(b, (b.lock ? 0.17 : 0.42) + (k * 0.49) / 21))
      }
      const sides = b.faces
        .map((f, i) => ({
          i,
          part: f.part,
          score: !!f.hinge,
          x: project(history[0][i][0])[0] + project(history[0][i][1])[0],
        }))
        .filter((f) => f.part === 2 && f.score)
        .sort((a, b) => a.x - b.x)
      for (const { i } of [sides[0], sides.at(-1)]) {
        for (let j = 0; j < history.length; j++) {
          const p = history[j][i].map(project)
          bg.globalAlpha = 0.32 + (0.62 * j) / history.length
          bg.strokeStyle = j > 16 ? '#ff8a46' : '#ff512b'
          bg.lineWidth = w < 550 ? 0.72 : 1.1
          bg.beginPath()
          bg.moveTo(...p[0])
          for (const q of p.slice(1)) bg.lineTo(...q)
          bg.closePath()
          bg.stroke()
        }
      }
      bg.globalAlpha = 1
      return
    }
    const { active, angles } = state.guide
    if (active < 0 || state.selected >= 0 || (b.faces[active].part === 3 && state.guide.turn < 0.97))
      return
    const pts = points[active].map(project)
    const path = (coords, colour, width) => {
      ink.lineWidth = width
      ink.strokeStyle = colour
      ink.beginPath()
      coords.forEach(([x, y], i) => (i ? ink.lineTo(x, y) : ink.moveTo(x, y)))
      ink.stroke()
    }
    if (b.faces[active].part === 6) {
      if (state.guide.turn >= 0.12) return
      const base = points[active].filter((p) => Math.abs(p[2] - points[active][0][2]) < 1e-6)
      ink.setLineDash([4, 4])
      for (const [x, y, z] of [base[0], base.at(-1)])
        path([project([x, y, z]), project([x, y, b.t / 2])], '#ff9362', 1.6)
      ink.setLineDash([])
      return
    }
    const avg = (a, b) => a.map((v, i) => (v + b[i]) / 2)
    const centre = avg(pts[0], pts[1])
    // The arc follows the free edge midpoint as this joint alone turns.
    // All ancestors are stationary within one cue. Cache in world space,
    // then re-project only these points while the joint or camera moves.
    if (arcBlank !== b || arcFace !== active) {
      arcBlank = b
      arcFace = active
      arcPoints = Array.from({ length: 21 }, (_, i) => {
        const a = angles.slice()
        a[active] = i / 20
        const moving = pose(b, { angles: a })[active]
        return avg(moving[2], moving[3])
      })
    }
    const arc = arcPoints.map(project)
    const radius = Math.max(...arc.map(([x, y]) => Math.hypot(x - centre[0], y - centre[1])))
    const factor = Math.min(6, Math.max(1, (Math.min(w, h) * 0.105) / Math.max(1, radius)))
    const curve = arc.map((p) => p.map((v, i) => centre[i] + factor * (v - centre[i])))
    const point = curve.at(-1),
      start = curve.at(-4)
    const angle = Math.atan2(point[1] - start[1], point[0] - start[0])
    const arrow = [-0.54, 0.54].map((a) => [
      point[0] - 10 * Math.cos(a + angle),
      point[1] - 10 * Math.sin(a + angle),
    ])
    path(pts.slice(0, 2), '#231d19', 4)
    ink.setLineDash(b.faces[active].part === 3 ? [7, 3, 1, 3] : [5, 3])
    path(pts.slice(0, 2), '#fff5d7', 2.2)
    ink.setLineDash([])
    for (const [c, l] of [
      ['#211e1c', 4.7],
      ['#ff6333', 2.4],
    ]) {
      path(curve, c, l)
      path([arrow[0], point, arrow[1]], c, l)
    }
  }
  return {
    paint,
    dispose() {
      back.remove()
      front.remove()
    },
  }
}
