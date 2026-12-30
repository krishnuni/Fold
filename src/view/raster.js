// Orthographic Canvas fallback. Forward project the actual Three scene,
// interpolate view depth across triangles and keep a per-pixel depth buffer.
import * as T from '../vendor/three.js'
const clamp = (v, hi = 1) => Math.max(0, Math.min(hi, v))
const light = new T.Vector3(-0.46, -0.48, 1).normalize()
export class Raster {
  constructor() {
    this.domElement = document.createElement('canvas')
    this.ctx = this.domElement.getContext('2d')
    this.shadowMap = {}
    this.ratio = 1
  }
  setPixelRatio(n) {
    this.ratio = n
  }
  setSize(w, h) {
    const k = Math.min(this.ratio, 1500 / Math.max(w, h))
    this.domElement.width = Math.round(w * k)
    this.domElement.height = Math.round(h * k)
    this.depth = new Float32Array(this.domElement.width * this.domElement.height)
  }
  dispose() {
    this.depth = null
  }
  render(scene, cam) {
    const { width: w, height: h } = this.domElement
    if (!w || !h) return
    const g = this.ctx,
      z = this.depth,
      image = g.createImageData(w, h),
      rgba = image.data
    z.fill(-Infinity)
    const trans = new T.Matrix4(),
      vertex = new T.Vector3(),
      normal = new T.Vector3()
    const view = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const eye = new T.Vector3(0, 0, 1).transformDirection(cam.matrixWorld)
    const shadows = [],
      lines = []
    scene.updateMatrixWorld()
    const world = new T.Vector3()
    scene.traverseVisible((mesh) => {
      if (mesh.isLine) {
        if (!mesh.isLineSegments) {
          const attr = mesh.geometry.attributes.position
          lines.push(
            [0, 1].map((i) => {
              const p = new T.Vector3()
                .fromBufferAttribute(attr, i)
                .applyMatrix4(mesh.matrixWorld)
                .applyMatrix4(view)
              return [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2, p.z]
            }),
          )
        }
        return
      }
      if (!mesh.isMesh || !mesh.castShadow || (mesh.material?.transparent && mesh.material.map)) return
      const geo = mesh.geometry,
        idx = geo.index?.array,
        pos = geo.attributes.position
      const isPaper = Array.isArray(mesh.material)
      trans.multiplyMatrices(view, mesh.matrixWorld)
      const verts = new Float32Array(pos.count * 3)
      for (let i = 0, j = 0; i < pos.count; i++, j += 3) {
        vertex.fromBufferAttribute(pos, i).applyMatrix4(trans)
        verts[j] = ((vertex.x + 1) * w) / 2
        verts[j + 1] = ((1 - vertex.y) * h) / 2
        verts[j + 2] = -vertex.z * 5000
      }
      const nm = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
      const size = idx ? idx.length : pos.count
      const projected = []
      for (let i = 0; i < size; i += 3) {
        const a = (idx ? idx[i] : i) * 3,
          b = (idx ? idx[i + 1] : i + 1) * 3,
          c = (idx ? idx[i + 2] : i + 2) * 3
        const x = verts[a],
          y = verts[a + 1],
          dx = verts[b] - x,
          dy = verts[b + 1] - y,
          ex = verts[c] - x,
          ey = verts[c + 1] - y
        const det = dx * ey - dy * ex
        if (Math.abs(det) < 0.00001) continue
        const l = Math.max(0, Math.ceil(Math.min(x, x + dx, x + ex))),
          r = Math.min(w - 1, Math.floor(Math.max(x, x + dx, x + ex)))
        const t = Math.max(0, Math.ceil(Math.min(y, y + dy, y + ey))),
          end = Math.min(h - 1, Math.floor(Math.max(y, y + dy, y + ey)))
        if (l > r || t > end) continue
        normal.fromBufferAttribute(geo.attributes.normal, a / 3).applyNormalMatrix(nm)
        if (normal.dot(eye) < 0) normal.negate()
        const diffuse = Math.max(-0.45, normal.dot(light))
        const mat = isPaper ? mesh.material[i < (geo.groups[0]?.count ?? 0) ? 0 : 1] : mesh.material
        const exposure = (isPaper ? 0.75 : 0.78) + 0.305 * diffuse
        const hex = mat.color.getHex(),
          red = (hex >> 16) * exposure,
          green = ((hex >> 8) & 255) * exposure,
          blue = (hex & 255) * exposure
        if (isPaper && i < geo.groups[0].count) {
          const tri = []
          for (const k of [a, b, c]) {
            world.fromBufferAttribute(pos, k / 3).applyMatrix4(mesh.matrixWorld)
            world.x += world.z * 0.24
            world.y += world.z * 0.28
            world.z = 0
            world.applyMatrix4(view)
            tri.push([((world.x + 1) * w) / 2, ((1 - world.y) * h) / 2])
          }
          projected.push(tri)
        }
        for (let row = t; row <= end; row++)
          for (let col = l; col <= r; col++) {
            const u = ((col - x) * ey - (row - y) * ex) / det,
              v = ((row - y) * dx - (col - x) * dy) / det
            if (u < -0.000001 || v < -0.000001 || u + v > 1.000001) continue
            const depth =
              verts[a + 2] + u * (verts[b + 2] - verts[a + 2]) + v * (verts[c + 2] - verts[a + 2])
            const p = row * w + col
            if (depth < z[p]) continue
            z[p] = depth
            const noise = isPaper ? (((p * 179424673) & 255) / 255 - 0.5) * 9 : 0
            const alpha = mat.opacity
            rgba[p * 4] = (red + noise) * alpha + rgba[p * 4] * (1 - alpha)
            rgba[p * 4 + 1] = (green + noise) * alpha + rgba[p * 4 + 1] * (1 - alpha)
            rgba[p * 4 + 2] = (blue + noise) * alpha + rgba[p * 4 + 2] * (1 - alpha)
            rgba[p * 4 + 3] = 255
          }
      }
      if (projected.length) shadows.push(projected)
    })
    const k = w / (cam.right - cam.left)
    const offsets = Array.from({ length: 12 }, (_, i) =>
      Math.max(1, Math.round(k * (i + 1) ** 1.42 * 0.33)),
    )
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++, p++) {
        if (!isFinite(z[p])) continue
        let ao = 0
        for (const d of offsets)
          for (const delta of [d, -d, d * w, -d * w]) {
            const diff = z[p + delta] - z[p]
            if (diff > 0 && diff < 45) ao += clamp((diff * k) / d - 0.82) / 3
          }
        const shade = 1 - ao * 0.033
        for (let i = 0; i < 3; i++) rgba[p * 4 + i] *= shade
      }
    for (const [[x, y, a], [u, v, b]] of lines) {
      const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y)))
      for (let i = 0; i < n; i++) {
        if (i % 12 > 7) continue
        const p = Math.round(y + ((v - y) * i) / n) * w + Math.round(x + ((u - x) * i) / n)
        if (Math.abs(z[p] + 5000 * (a + ((b - a) * i) / n)) < 0.8) rgba.set([142, 109, 82, 255], 4 * p)
      }
    }
    const buffer = this.buffer ?? (this.buffer = document.createElement('canvas'))
    buffer.width = w
    buffer.height = h
    buffer.getContext('2d').putImageData(image, 0, 0)
    g.clearRect(0, 0, w, h)
    if (eye.z > 0) {
      g.save()
      g.fillStyle = '#52432e'
      for (const list of shadows) {
        g.beginPath()
        for (const [a, b, c] of list) {
          const side = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
          if (side < 0) continue
          g.moveTo(...a)
          g.lineTo(...b)
          g.lineTo(...c)
          g.closePath()
        }
        g.fill()
      }
      const shade = g.getImageData(0, 0, w, h),
        mask = shade.data
      // Two box blurs in each direction soften the projected silhouette.
      let from = new Float32Array(w * h),
        to = new Float32Array(w * h)
      for (let p = 0; p < from.length; p++) from[p] = mask[4 * p + 3]
      const radius = Math.round(Math.min(32, k * 5))
      for (const stride of [1, w, 1, w]) {
        const count = stride === 1 ? h : w,
          n = stride === 1 ? w : h
        for (let j = 0; j < count; j++) {
          const st = stride === 1 ? j * w : j
          let sum = 0
          for (let i = -radius; i < n; i++) {
            if (i + radius < n) sum += from[st + (i + radius) * stride]
            if (i > radius) sum -= from[st + (i - radius - 1) * stride]
            if (i >= 0) to[st + i * stride] = sum / (2 * radius + 1)
          }
        }
        ;[to, from] = [from, to]
      }
      for (let p = 0; p < from.length; p++) {
        mask[4 * p] = 54
        mask[4 * p + 1] = 40
        mask[4 * p + 2] = 26
        mask[4 * p + 3] = from[p] * 0.24
      }
      g.putImageData(shade, 0, 0)
      g.restore()
    }
    g.drawImage(buffer, 0, 0)
  }
}
