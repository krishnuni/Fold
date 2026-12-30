import * as T from '../vendor/three.js'
import { Raster } from './raster.js'
import { layers } from './print.js'
import { pose, panelFrames, ribTravel } from '../engine/fold.ts'
import { release } from './objects.js'
import { clamp } from '../engine/geometry.ts'

function surface() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  const pixels = ctx.createImageData(512, 512)
  let seed = 12345
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const t = 211 + (44 * seed) / 4294967296
    pixels.data.set([t, t, t, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(0.011, 0.011)
  return map
}
function letter(index) {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#625541'
  ctx.font = '500 60px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(String.fromCharCode(65 + index), 48, 68)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return new T.Mesh(
    new T.PlaneGeometry(7, 7),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.72, depthWrite: false }),
  )
}
function board(b, stock) {
  const group = new T.Group(),
    grain = surface()
  const paper = [0xfff4dd, 0xd3a06a, 0xb0b0ab][stock],
    core = [0xbd9a70, 0x98704a, 0x85817d][stock]
  const fibres = new T.MeshStandardMaterial({ color: core, map: grain, roughness: 1 })
  const crease = new T.LineDashedMaterial({ color: 0x855f47, dashSize: 2, gapSize: 1.3 })
  const rim = new T.LineBasicMaterial({ color: 0x614e35, transparent: true, opacity: 0.39 })
  b.faces.forEach((f, i) => {
    const shapePoints = f.part === 6 ? b.cradle.ribs[-2 - f.rail].loop : f.poly
    const tint = f.part === 6 ? 0xbeb5f5 : paper
    const path = shapePoints.map((p) => new T.Vector2(...p))
    const shape = new T.Shape(path)
    if (!i)
      for (const hole of b.holes) shape.holes.push(new T.Path(hole.map((p) => new T.Vector2(...p))))
    const skin = new T.MeshStandardMaterial({ map: grain, color: tint, roughness: 0.96 })
    const geo = new T.ExtrudeGeometry(shape, { depth: b.t, bevelEnabled: false }).translate(
      0,
      0,
      -b.t / 2,
    )
    const mesh = new T.Mesh(geo, [skin, fibres])
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData = { id: i, paper: tint }
    mesh.matrixAutoUpdate = false
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geo, 22), rim))
    if (f.hinge) {
      const dash = new T.Line(
        new T.BufferGeometry().setFromPoints(f.hinge.map((p) => new T.Vector3(...p, b.t / 2 + 0.06))),
        crease,
      )
      dash.computeLineDistances()
      mesh.add(dash)
    }
    if (f.part === 0) {
      const r = b.rails[f.rail]
      for (const sign of [1, -1]) {
        const label = letter(f.rail)
        label.position.set(
          r.origin[0] + (r.u[0] * r.length) / 2 + r.n[0] * r.h * 0.55,
          r.origin[1] + (r.u[1] * r.length) / 2 + r.n[1] * r.h * 0.55,
          sign * (b.t / 2 + 0.08),
        )
        label.rotation.z = Math.atan2(r.u[1], r.u[0]) + (sign > 0 ? Math.PI : 0)
        if (sign < 0) label.rotateX(Math.PI)
        mesh.add(label)
      }
    }
    group.add(mesh)
  })
  return group
}
function shade(z) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const map = new T.CanvasTexture(c)
  const m = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  m.position.z = z
  m.renderOrder = -1
  m.userData.paint = (polys, width, blur, alpha) => {
    m.scale.set(width, width, 1)
    const g = c.getContext('2d')
    g.clearRect(0, 0, 512, 512)
    g.save()
    g.translate(256, 256)
    g.scale(512 / width, -512 / width)
    g.shadowColor = 'rgba(47,32,14,' + alpha + ')'
    g.shadowBlur = blur
    g.shadowOffsetX = 1024
    g.fillStyle = '#40372b'
    // Draw outside the texture and bring back only the blurred shadow.
    for (const poly of polys) {
      g.beginPath()
      for (const [x, y] of poly) g.lineTo(x - width * 2, y)
      g.closePath()
      g.fill()
    }
    g.restore()
    map.needsUpdate = true
  }
  return m
}
export function mount(el, pick, fail) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000)
  camera.up.set(0, 0, 1)
  let renderer
  try {
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: false })
  } catch {
    renderer = new Raster()
  }
  const canvas = renderer.domElement
  el.append(canvas)
  const print = layers(el)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  scene.add(new T.HemisphereLight(0xfffaff, 0xfff2e5, 1.46))
  const sun = new T.DirectionalLight(0xfff9ed, 1.76)
  sun.position.set(-260, -240, 590)
  sun.castShadow = true
  const res = el.clientWidth < 700 ? 1024 : 2048
  sun.shadow.mapSize.set(res, res)
  sun.shadow.normalBias = 0.14
  sun.shadow.bias = -0.00016
  sun.shadow.radius = 4
  scene.add(sun)
  const edge = new T.DirectionalLight(0xe5eeff, 0.46)
  edge.position.set(60, 130, 80)
  scene.add(edge)
  const ground = shade(-2),
    occlusion = shade(0.5)
  const floor = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.ShadowMaterial({ opacity: 0.12 }))
  floor.receiveShadow = true
  scene.add(ground, floor, occlusion)
  let state,
    assembly,
    object,
    points = [],
    extent = 200,
    view = 200,
    az = 0.58,
    elv = 0.78,
    zoom = 1
  const ray = new T.Raycaster()
  function draw() {
    if (!state || !el.clientWidth || !el.clientHeight) return
    const w = el.clientWidth,
      h = el.clientHeight
    const aspect = w / h,
      pitch = elv - (state.guide?.turn || 0) * 1.66,
      cr = Math.cos(pitch)
    camera.position.set(Math.sin(az) * cr * 3000, -Math.cos(az) * cr * 3000, Math.sin(pitch) * 3000)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const center = new T.Vector3(),
      bounds = new T.Box3()
    for (const [i, ps] of points.entries()) {
      // Fit the entire insertion path once. Following each moving crown
      // would make the camera jump back out for every new rib.
      const b = state.r.blank
      if (b.faces[i].part === 6 && state.guide && !state.guide.flat && !state.iso) {
        const rib = b.cradle.ribs[-2 - b.faces[i].rail]
        const z = b.t / 2 + state.guide.staging * ribTravel(b)
        for (const [u, d] of rib.loop) {
          const point = rib.axis ? [rib.at, u, z + d] : [u, rib.at, z + d]
          bounds.expandByPoint(new T.Vector3(...point).applyMatrix4(camera.matrixWorldInverse))
        }
        continue
      }
      if (!assembly.children[i].visible) continue
      for (const p of ps)
        bounds.expandByPoint(new T.Vector3(...p).applyMatrix4(camera.matrixWorldInverse))
    }
    const framing = state.guide?.framing ?? 1
    if (state.show && !state.iso && framing > 0) {
      const [w, d, z] = state.size
      for (let i = 0; i < 8; i++)
        bounds.expandByPoint(
          new T.Vector3(
            w * ((i & 1) - 0.5),
            d * (((i >> 1) & 1) - 0.5),
            (z * (i >> 2) + (state.r.blank.cradle?.lift ?? 0) + (state.separation || 0)) * framing,
          ).applyMatrix4(camera.matrixWorldInverse),
        )
    }
    bounds.getCenter(center)
    const size = bounds.getSize(new T.Vector3())
    const margin = w < 570 ? 0.86 : state.guide ? 0.83 : 0.73
    view = Math.max(size.x / (aspect * margin), size.y / (h < 390 ? 0.76 : 0.81)) / zoom
    const y = center.y
    camera.left = center.x - (view * aspect) / 2
    camera.right = center.x + (view * aspect) / 2
    camera.top = y + view / 2
    camera.bottom = y - view / 2
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    print.paint(state, camera, points)
    const overlay = el.parentElement.querySelector('.axes')
    if (overlay)
      for (const [i, n] of [
        [0, 'X'],
        [1, 'Y'],
        [2, 'Z'],
      ]) {
        const unit = new T.Vector3()
        unit.setComponent(i, 1)
        unit.transformDirection(camera.matrixWorldInverse)
        const line = overlay.querySelector('line[data-name="' + n + '"]'),
          text = overlay.querySelector('text[data-name="' + n + '"]')
        line.setAttribute('x2', 43 + unit.x * 25)
        line.setAttribute('y2', 43 - unit.y * 25)
        text.setAttribute('x', 43 + unit.x * 35)
        text.setAttribute('y', 46 - unit.y * 35)
      }
  }
  function resize() {
    if (!el.clientWidth || !el.clientHeight) return
    renderer.setSize(el.clientWidth, el.clientHeight, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  function update(next) {
    const prev = state
    state = next
    const { r, show, time, stock, selected, iso } = state,
      b = r.blank
    if (!assembly || prev.r !== r || prev.stock !== stock) {
      if (assembly) {
        scene.remove(assembly)
        release(assembly)
      }
      assembly = board(b, stock)
      scene.add(assembly)
      extent = Math.max(b.box.w, b.box.h)
      const q = extent * 0.8
      Object.assign(sun.shadow.camera, { left: -q, right: q, top: q, bottom: -q, far: 5000 })
      sun.shadow.camera.updateProjectionMatrix()
      sun.position.set(-0.55 * extent, -0.45 * extent, 1.6 * extent)
      ground.position.z = -b.t * 1.6
      floor.position.z = -b.t * 1.7
      occlusion.position.z = b.t / 2 + 0.04
      occlusion.userData.paint([r.outline], extent, 16, 0.63)
    }
    if (object !== state.obj.group) {
      if (object) scene.remove(object)
      object = state.obj.group
      scene.add(object)
      object.traverse((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true
      })
      az = 0.58
      elv = 0.78
      zoom = 1
    }
    object.scale.setScalar(state.scale)
    object.rotation.set(...state.angles.map((a) => (a * Math.PI) / 180), 'ZYX')
    object.position.set(...state.offset)
    const guide = state.guide
    const liftDistance = guide
      ? guide.lift *
        (Math.max(state.size[2], ...b.rails.map((r) => r.h)) +
          1.55 * Math.max(state.size[0], state.size[1]))
      : 0
    object.position.z += b.t / 2 + (b.cradle?.lift ?? 0) + liftDistance + (state.separation || 0)
    object.visible = show && !iso && (!guide || guide.lift < 1)
    occlusion.visible = object.visible && !b.cradle && liftDistance < b.t
    // The shadow map already follows the moving panels. Reserve the
    // supplementary blurred contact texture for the stationary overview.
    ground.visible = !iso && !guide
    floor.visible = !iso && !(guide?.turn > 0.46)
    const frames = panelFrames(b, guide || time)
    points = pose(b, guide || time, frames)
    assembly.children.forEach((mesh, i) => {
      const f = b.faces[i]
      mesh.material[0].color.set(
        i === selected ? 0xffaf6c : i === guide?.active ? 0xff6334 : mesh.userData.paper,
      )
      mesh.visible = !iso || f.rail === b.faces[selected]?.rail
      if (!i) return
      if (f.part === 6) {
        const rib = b.cradle.ribs[-2 - f.rail]
        const z = points[i][0][2]
        mesh.visible =
          mesh.visible &&
          (!guide || guide.flat || iso || (guide.angles[i] !== undefined && guide.turn < 0.12))
        if (guide?.flat || (!guide && time === 0)) {
          const [x, y] = f.poly[0]
          const turned = f.poly[1][1] > y
          mesh.matrix
            .makeRotationZ(turned ? Math.PI / 2 : 0)
            .setPosition(x - (turned ? 0 : rib.left), y - (turned ? rib.left : 0), 0)
        } else {
          mesh.matrix.makeRotationX(Math.PI / 2)
          if (rib.axis) mesh.matrix.premultiply(new T.Matrix4().makeRotationZ(Math.PI / 2))
          mesh.matrix.setPosition(rib.axis ? rib.at : 0, rib.axis ? 0 : rib.at, z)
        }
        mesh.matrixWorldNeedsUpdate = true
        return
      }
      const r = b.rails[f.rail],
        st = frames[i]
      const n = new T.Vector3(...r.u, 0)
      const anchor = new T.Vector3(...r.origin, 0)
      const dest = anchor
        .clone()
        .add(
          new T.Vector3(
            r.n[0] * (st.x - st.s * st.dx),
            r.n[1] * (st.x - st.s * st.dx),
            st.z - st.s * st.dz,
          ),
        )
      mesh.matrix.makeRotationAxis(n, -Math.atan2(st.dz, st.dx))
      mesh.matrix.setPosition(dest.sub(anchor.applyMatrix4(mesh.matrix)))
      mesh.matrixWorldNeedsUpdate = true
    })
    if (!guide && (!prev || prev.time !== time || prev.r !== r || prev.guide)) {
      ground.userData.paint(
        points.map((poly) => poly.map(([x, y, z]) => [x + z * 0.18, y + z * 0.12])),
        extent * 1.45,
        27,
        0.19,
      )
    }
    draw()
  }
  const ptr = new Map()
  let drag = false,
    distance = 0
  const apart = () => {
    const [a, b] = [...ptr.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    ptr.set(e.pointerId, [e.clientX, e.clientY])
    if (ptr.size === 2) distance = apart()
    drag = ptr.size > 1
  }
  canvas.onpointermove = (e) => {
    if (!ptr.has(e.pointerId)) return
    const [x, y] = ptr.get(e.pointerId),
      dx = e.clientX - x,
      dy = e.clientY - y
    if (!drag && Math.abs(dx) + Math.abs(dy) < 3) return
    drag = true
    ptr.set(e.pointerId, [e.clientX, e.clientY])
    if (ptr.size === 2) {
      zoom = clamp((zoom * apart()) / Math.max(1, distance), 0.4, 5)
      distance = apart()
    } else {
      az -= dx * 0.008
      elv = clamp(elv + dy * 0.008, -1.54, 1.567)
    }
    draw()
  }
  canvas.onpointercancel = (e) => ptr.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    ptr.delete(e.pointerId)
    if (drag || !assembly) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) * 2) / rect.width - 1,
        y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
      },
      camera,
    )
    const hit = ray.intersectObjects(
      assembly.children.filter((m) => m.visible),
      false,
    )[0]
    pick(hit?.object.userData.id ?? -1)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(-e.deltaY * 0.002), 0.4, 5)
    draw()
  }
  canvas.onwebglcontextlost = (e) => {
    e.preventDefault()
    fail()
  }
  return {
    update,
    command(cmd) {
      if (cmd === 'Home') {
        az = 0.58
        elv = 0.78
        zoom = 1
      }
      if (cmd === 'Top') {
        az = 0
        elv = 1.57079
        zoom = 1
      }
      if (cmd === 'Front') {
        az = 0
        elv = 0.02
        zoom = 1
      }
      if (cmd === 'Right') {
        az = Math.PI / 2
        elv = 0.02
        zoom = 1
      }
      if (cmd === 'ArrowLeft') az -= 0.14
      if (cmd === 'ArrowRight') az += 0.14
      if (cmd === 'ArrowUp') elv = clamp(elv + 0.14, -1.54, 1.56)
      if (cmd === 'ArrowDown') elv = clamp(elv - 0.14, -1.54, 1.56)
      if (cmd === '+' || cmd === '-') zoom = clamp(zoom * (cmd === '+' ? 1.18 : 0.85), 0.4, 5)
      draw()
    },
    destroy() {
      observer.disconnect()
      if (object) scene.remove(object)
      release(scene)
      sun.shadow.dispose()
      renderer.dispose()
      print.dispose()
      canvas.remove()
    },
  }
}
