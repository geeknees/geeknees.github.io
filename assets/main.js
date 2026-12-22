// ABOUTME: Renders the landscape with WebGL2 and ties the camera, time of day, and labels to scrolling.
import * as GLSL from './shaders.js'
import { HALF } from './world.js'

const LANG = document.documentElement.lang.slice(0, 2)
const DIARY = 'https://nikki.geeknees.com'
const MANABI = 'https://kotowari-modoki.github.io/manabi-commons'
const SUBJECTS = [
  { name: { ja: '国語', en: 'Japanese', zh: '国语（日语）' }, slug: 'japanese', at: [38, -12], color: [196, 176, 84] },
  { name: { ja: '算数・数学', en: 'Math', zh: '数学' }, slug: 'math/elementary-math-overview', at: [58, -14], color: [122, 158, 78] },
  { name: { ja: '理科', en: 'Science', zh: '理科' }, slug: 'science', at: [70, 2], color: [92, 138, 92] },
  { name: { ja: '社会', en: 'Social studies', zh: '社会' }, slug: 'social', at: [28, 4], color: [184, 132, 74] },
  { name: { ja: '英語', en: 'English', zh: '英语' }, slug: 'english/elementary-foreign-language-summary', at: [48, 5], color: [214, 196, 92] },
  { name: { ja: '音楽', en: 'Music', zh: '音乐' }, slug: 'music', at: [64, 20], color: [150, 126, 178] },
  { name: { ja: '図工・アート', en: 'Art', zh: '美术' }, slug: 'art', at: [33, 20], color: [196, 104, 98] },
  { name: { ja: '家庭科', en: 'Home economics', zh: '家政' }, slug: 'home-economics', at: [49, 26], color: [212, 190, 160] },
  { name: { ja: '体育', en: 'PE', zh: '体育' }, slug: 'physical-education', at: [48, -4], color: [138, 170, 64] }
]
const FIELDS_OF_STUDY = [
  { name: { ja: '教育研究', en: 'Education research', zh: '教育研究' }, at: [-31, 59] },
  { name: { ja: '組織設計', en: 'Organization design', zh: '组织设计' }, at: [5, 46] },
  { name: { ja: '創作', en: 'Creative work', zh: '创作' }, at: [14, 67] }
]

const canvas = document.querySelector('#scene')
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const small = matchMedia('(max-width: 760px)')
const chapters = [...document.querySelectorAll('[data-chapter]')]

// ---- math ----
const mix = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function mul(a, b) {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}
function look(eye, target) {
  const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x)
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1])
}
function invert(m) {
  const a = Array.from({ length: 4 }, (_, r) => [...Array.from({ length: 4 }, (_, c) => m[c * 4 + r]), ...[0, 1, 2, 3].map((c) => +(c === r))])
  for (let i = 0; i < 4; i++) {
    let p = i
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r
    ;[a[i], a[p]] = [a[p], a[i]]
    const d = a[i][i]
    for (let c = 0; c < 8; c++) a[i][c] /= d
    for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c] }
  }
  const o = new Float32Array(16)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]
  return o
}

// ---- the day ----
// Camera and light at each chapter. `p` is the chapter position along the page.
const CAMERA = [
  { p: 0, eye: [40, 37, 108], at: [-26, 23, -28] },
  { p: 1, eye: [-24, 29, 24], at: [-43, 25, -40] },
  { p: 1.5, eye: [12, 42, 42], at: [4, 14, -20] },
  { p: 2, eye: [68, 35, 56], at: [48, 6, 4] },
  { p: 2.5, eye: [56, 33, 88], at: [8, 4, 44] },
  { p: 3, eye: [18, 46, 128], at: [-13, 0, 60] },
  { p: 4, eye: [2, 7.5, 104], at: [-31, 27, -30] }
]
const DAY = [
  { p: 0, time: 5.4, sun: [0.8, 0.13, -0.5], sunC: [3.9, 1.75, 0.8], top: [0.075, 0.13, 0.29], hor: [0.62, 0.36, 0.3], amb: [0.13, 0.16, 0.27], fog: 0.0042, stars: 0.12, lamp: 0.75, slab: [6, 21, 0.76, 1], exp: 1.05 },
  { p: 1, time: 7.6, sun: [0.72, 0.42, 0.42], sunC: [2.9, 2.2, 1.5], top: [0.12, 0.25, 0.5], hor: [0.56, 0.57, 0.6], amb: [0.2, 0.25, 0.35], fog: 0.0036, stars: 0, lamp: 0.24, slab: [5, 15, 0.5, 0.7], exp: 0.9 },
  { p: 2, time: 12, sun: [-0.42, 0.82, 0.3], sunC: [2.75, 2.5, 2.1], top: [0.12, 0.3, 0.62], hor: [0.55, 0.67, 0.78], amb: [0.24, 0.3, 0.4], fog: 0.0028, stars: 0, lamp: 0, slab: [27, 38, 0.36, 0.5], exp: 0.86 },
  { p: 3, time: 16.8, sun: [-0.8, 0.27, -0.42], sunC: [3.9, 1.95, 0.85], top: [0.11, 0.17, 0.36], hor: [0.6, 0.42, 0.36], amb: [0.25, 0.27, 0.4], fog: 0.0026, stars: 0, lamp: 0.55, slab: [2, 7, 0.36, 0.3], exp: 1.12 },
  { p: 4, time: 20.2, sun: [0.5, 0.5, 0.6], sunC: [0.15, 0.21, 0.36], top: [0.008, 0.016, 0.045], hor: [0.035, 0.055, 0.105], amb: [0.02, 0.03, 0.06], fog: 0.003, stars: 1, lamp: 1.15, slab: [3, 11, 0.42, 0.5], exp: 1.5 }
]
function sampleDay(p) {
  let i = 0
  while (i < DAY.length - 2 && p > DAY[i + 1].p) i++
  const a = DAY[i], b = DAY[i + 1], f = ease(0, 1, (p - a.p) / (b.p - a.p)), o = {}
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, j) => mix(v, b[k][j], f)) : mix(a[k], b[k], f)
  if (p > 3) {
    // The sun sets before the moonlight comes up from the other side.
    const s = p - 3
    if (s < 0.5) { o.sun = [-0.8, mix(0.27, -0.12, s * 2), -0.42]; o.sunC = a.sunC.map((v) => v * (1 - ease(0.15, 0.5, s))) }
    else { o.sun = b.sun; o.sunC = b.sunC.map((v) => v * ease(0.5, 0.9, s)) }
  }
  o.sun = norm(o.sun)
  return o
}
function sampleCamera(p) {
  const K = CAMERA
  let i = 0
  while (i < K.length - 2 && p > K[i + 1].p) i++
  const f = clamp((p - K[i].p) / (K[i + 1].p - K[i].p)), q = [K[Math.max(0, i - 1)], K[i], K[i + 1], K[Math.min(K.length - 1, i + 2)]]
  const cr = (k) => [0, 1, 2].map((c) => {
    const [a, b, d, e] = q.map((v) => v[k][c])
    return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f)
  })
  return { eye: cr('eye'), at: cr('at') }
}

// Camera positions on wide and narrow screens, so no tree is planted in front of the lens.
function cameraPath() {
  const out = []
  for (let p = 0; p <= 4; p += 0.1) {
    const { eye, at } = sampleCamera(p)
    for (const pull of [1, 1.2, 1.42]) out.push(eye.map((v, i) => at[i] + (v - at[i]) * pull))
  }
  return out
}

// ---- diary posts ----
async function loadPosts() {
  const saved = await fetch(`/assets/posts-${LANG}.json`).then((r) => r.json())
  try {
    // The live index has new posts first; the saved list covers slow or failed loads.
    const text = await fetch(`${DIARY}/llms.txt`, { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.text() : ''))
    const found = new Map(saved.map((v) => [v.p.toLowerCase(), v]))
    const prefix = LANG === 'ja' ? '/posts/' : `/${LANG}/posts/`
    for (const [, t, p, d] of text.matchAll(/^- \[(.+?)\]\(https:\/\/nikki\.geeknees\.com(\/[^)]+)\) \((\d{4}-\d\d-\d\d)/gm)) if (p.startsWith(prefix)) found.set(p.toLowerCase(), { t, p, d })
    return [...found.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  } catch {
    return saved
  }
}

function geometry() {
  const tri = (out, a, b, c, tag, n) => {
    const m = n || norm(cross(sub(b, a), sub(c, a)))
    for (const p of [a, b, c]) out.push(...p, tag, ...(Array.isArray(m[0]) ? m[0] : m))
  }
  const tree = []
  const ring = (y, r, k, turn) => { const a = ((k + turn) / 7) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r] }
  for (const [y0, y1, r, turn] of [[0.35, 1.35, 0.62, 0], [0.95, 1.85, 0.47, 0.5], [1.5, 2.35, 0.3, 0.2]]) {
    for (let k = 0; k < 7; k++) {
      const a = ring(y0, r, k, turn), b = ring(y0, r, k + 1, turn), top = [0, y1, 0]
      for (const p of [top, b, a]) { const o = p === top ? [a[0] + b[0], 1, a[2] + b[2]] : [p[0], 0.35 * r, p[2]]; tree.push(...p, 0, ...norm(o)) }
    }
  }
  for (let k = 0; k < 4; k++) {
    const c = (i) => [Math.cos(i * Math.PI / 2) * 0.07, Math.sin(i * Math.PI / 2) * 0.07]
    const [x0, z0] = c(k), [x1, z1] = c(k + 1)
    tri(tree, [x0, 0, z0], [x0, 0.5, z0], [x1, 0, z1], 1); tri(tree, [x1, 0, z1], [x0, 0.5, z0], [x1, 0.5, z1], 1)
  }
  const quad = (o, a, b, c, d, tag) => { tri(o, a, b, c, tag); tri(o, a, c, d, tag) }
  const box = (o, x0, y0, z0, x1, y1, z1, tag) => {
    quad(o, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tag); quad(o, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tag)
    quad(o, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tag); quad(o, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tag)
    quad(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], tag)
  }
  const house = []
  box(house, -0.5, 0, -0.5, 0.5, 0.75, 0.5, 0)
  for (const s of [-1, 1]) for (const x of [-0.3, 0, 0.3]) { const z = s * 0.505; const a = [x - 0.09, 0.3, z], b = [x + 0.09, 0.3, z], c = [x + 0.09, 0.55, z], d = [x - 0.09, 0.55, z]; s > 0 ? quad(house, a, b, c, d, 3) : quad(house, b, a, d, c, 3) }
  quad(house, [-0.62, 0.68, 0.66], [0.62, 0.68, 0.66], [0.62, 1.4, 0], [-0.62, 1.4, 0], 1); quad(house, [0.62, 0.68, -0.66], [-0.62, 0.68, -0.66], [-0.62, 1.4, 0], [0.62, 1.4, 0], 1)
  tri(house, [0.5, 0.7, 0.5], [0.5, 0.7, -0.5], [0.5, 1.3, 0], 0); tri(house, [-0.5, 0.7, -0.5], [-0.5, 0.7, 0.5], [-0.5, 1.3, 0], 0)
  const lantern = []
  box(lantern, -0.22, -0.3, -0.22, 0.22, 0.1, 0.22, 2); box(lantern, -0.09, 0.1, -0.09, 0.09, 0.62, 0.09, 2); box(lantern, -0.17, 0.62, -0.17, 0.17, 0.95, 0.17, 3)
  for (let k = 0; k < 4; k++) {
    const q = [[-0.33, -0.33], [0.33, -0.33], [0.33, 0.33], [-0.33, 0.33]], a = q[k], b = q[(k + 1) % 4]
    tri(lantern, [b[0], 0.95, b[1]], [a[0], 0.95, a[1]], [0, 1.25, 0], 2)
  }
  return { tree, house, lantern }
}

async function start() {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 is not available')
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  const posts = await loadPosts()
  const phone = small.matches || matchMedia('(pointer: coarse)').matches
  const { world, clouds } = await new Promise((resolve, reject) => {
    const w = new Worker('/assets/worker.js', { type: 'module' })
    w.onmessage = (e) => { resolve(e.data); w.terminate() }
    w.onerror = (e) => reject(new Error(e.message))
    w.postMessage({ size: phone ? 512 : 768, trees: phone ? 6000 : 15000, posts: posts.length, subjects: SUBJECTS, clear: cameraPath() })
  })
  const { n, h } = world
  const heightAt = (x, z) => {
    const gx = clamp((x + HALF) / (2 * HALF) * (n - 1), 0, n - 1.001), gz = clamp((z + HALF) / (2 * HALF) * (n - 1), 0, n - 1.001)
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * n + i
    return h[k] * (1 - u) * (1 - v) + h[k + 1] * u * (1 - v) + h[k + n] * (1 - u) * v + h[k + n + 1] * u * v
  }

  // ---- programs and buffers ----
  function program(vs, fs) {
    const p = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    const u = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i)
      u[a.name] = { at: gl.getUniformLocation(p, a.name), type: a.type }
    }
    return { p, u }
  }
  const P = {
    terrain: program(GLSL.terrainVS, GLSL.terrainFS), object: program(GLSL.objectVS, GLSL.objectFS),
    terrainDepth: program(GLSL.terrainVS, GLSL.depthFS), objectDepth: program(GLSL.objectVS, GLSL.depthFS),
    bird: program(GLSL.birdVS, GLSL.birdFS), sky: program(GLSL.quadVS, GLSL.skyFS), cloud: program(GLSL.quadVS, GLSL.cloudFS),
    glow: program(GLSL.glowVS, GLSL.glowFS), down: program(GLSL.quadVS, GLSL.downFS), blur: program(GLSL.quadVS, GLSL.blurFS), grade: program(GLSL.quadVS, GLSL.gradeFS)
  }
  function use(prog, values) {
    gl.useProgram(prog.p)
    let unit = 0
    for (const k in prog.u) {
      const { at, type } = prog.u[k], v = values[k]
      if (v === undefined) continue
      if (type === gl.FLOAT) gl.uniform1f(at, v)
      else if (type === gl.INT) gl.uniform1i(at, v)
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v)
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v)
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v)
      else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(at, false, v)
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, v); gl.uniform1i(at, unit++) }
    }
  }
  function texture(internal, w, ht, format, type, data, filter = gl.LINEAR, mip = false) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, ht, 0, format, type, data)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    return t
  }
  const T = {
    uHeight: texture(gl.R16F, n, n, gl.RED, gl.FLOAT, h),
    uNormal: texture(gl.RGBA8, n, n, gl.RGBA, gl.UNSIGNED_BYTE, world.normal, gl.LINEAR, true),
    uMask: texture(gl.RGBA8, n, n, gl.RGBA, gl.UNSIGNED_BYTE, world.mask, gl.LINEAR, true),
    uPaint: texture(gl.RGBA8, n, n, gl.RGBA, gl.UNSIGNED_BYTE, world.paint, gl.LINEAR, true)
  }
  T.uNoise = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, T.uNoise)
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, clouds.s, clouds.s, clouds.s, 0, gl.RED, gl.UNSIGNED_BYTE, clouds.data)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

  const grid = phone ? 384 : 640
  const index = new Uint32Array((grid - 1) * (grid - 1) * 6)
  for (let j = 0, k = 0; j < grid - 1; j++) for (let i = 0; i < grid - 1; i++) {
    const a = j * grid + i
    index[k++] = a; index[k++] = a + grid; index[k++] = a + 1; index[k++] = a + 1; index[k++] = a + grid; index[k++] = a + grid + 1
  }
  const terrain = gl.createVertexArray()
  gl.bindVertexArray(terrain)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW)
  const blank = gl.createVertexArray()

  function attribute(slot, size, stride, offset, divisor) {
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(slot, divisor)
  }
  function instanced(mesh, items) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW)
    attribute(0, 4, 7, 0, 0); attribute(1, 3, 7, 4, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(items), gl.STATIC_DRAW)
    attribute(2, 4, 8, 0, 1); attribute(3, 4, 8, 4, 1)
    return { vao, count: mesh.length / 7, instances: items.length / 8 }
  }
  const shape = geometry()
  const treeItems = []
  for (let i = 0; i < world.trees.length; i += 5) {
    const [x, y, z, s, r] = world.trees.subarray(i, i + 5)
    treeItems.push(x, y, z, r * 6.28, s * (0.9 + r * 0.25), s, s * (0.9 + r * 0.25), r)
  }
  const O = [
    [0, instanced(shape.tree, treeItems)],
    [1, instanced(shape.house, world.houses.flatMap(([x, y, z, a, w, t, d]) => [x, y, z, a, w * 1.25, t * 1.25, d * 1.25, 0]))],
    [2, instanced(shape.lantern, world.lanterns.flatMap(([x, y, z], i) => [x, y, z, i, 0.95, 0.95, 0.95, 0]))]
  ]
  const glow = gl.createVertexArray()
  gl.bindVertexArray(glow)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(world.lanterns.flatMap(([x, y, z], i) => [x, y + 0.75, z, i])), gl.STATIC_DRAW)
  attribute(0, 3, 4, 0, 1); attribute(1, 1, 4, 3, 1)

  // ---- render targets ----
  const shadowTex = texture(gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  const shadowFB = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0)
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)

  const colorFormat = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES))
  let F = null, quality = phone ? 1.35 : 1.5
  function target(w, ht, depth) {
    const t = texture(colorFormat[0], w, ht, colorFormat[1], colorFormat[2], null), fb = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    return { t, fb, w, h: ht, depth }
  }
  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, quality)
    const w = Math.max(2, Math.round(canvas.clientWidth * ratio)), ht = Math.max(2, Math.round(canvas.clientHeight * ratio))
    if (F && F.w === w && F.h === ht) return
    if (F) {
      for (const k of ['scene', 'cloud', 'a1', 'b1', 'a2', 'b2']) { gl.deleteTexture(F[k].t); gl.deleteFramebuffer(F[k].fb) }
      gl.deleteTexture(F.depth); gl.deleteRenderbuffer(F.rc); gl.deleteRenderbuffer(F.rd); gl.deleteFramebuffer(F.ms); gl.deleteFramebuffer(F.resolve)
    }
    canvas.width = w; canvas.height = ht
    F = { w, h: ht, scene: target(w, ht) }
    F.depth = texture(gl.DEPTH_COMPONENT24, w, ht, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST)
    F.resolve = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.resolve)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.scene.t, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, F.depth, 0)
    F.ms = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms)
    for (const [k, format, at] of [['rc', colorFormat[0], gl.COLOR_ATTACHMENT0], ['rd', gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      F[k] = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, F[k])
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, ht)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, F[k])
    }
    const s = (v, d) => Math.max(2, Math.round(v / d))
    F.cloud = target(s(w, 2), s(ht, 2))
    F.a1 = target(s(w, 4), s(ht, 4)); F.b1 = target(s(w, 4), s(ht, 4))
    F.a2 = target(s(w, 14), s(ht, 14)); F.b2 = target(s(w, 14), s(ht, 14))
  }
  const into = (f) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.fb : null); gl.viewport(0, 0, f ? f.w : canvas.width, f ? f.h : canvas.height) }
  const quad = () => { gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLES, 0, 3) }

  // ---- labels ----
  const layer = document.querySelector('#labels')
  let textEdge = 0
  const measure = () => { textEdge = chapters[1].firstElementChild.getBoundingClientRect().right + 16 }
  measure()
  addEventListener('resize', measure)
  const labels = []
  function label(kind, chapter, pos, text, href) {
    const el = document.createElement(href ? 'a' : 'span')
    el.className = `label ${kind}`
    if (href) el.href = href
    el.textContent = text
    layer.append(el)
    labels.push({ el, pos, chapter, kind })
  }
  let lastYear = ''
  posts.forEach((post, i) => {
    const year = post.d.slice(0, 4)
    if (year !== lastYear && ['2015', '2019', '2023', '2026'].includes(year)) label('year', 1, [world.lanterns[i][0], world.lanterns[i][1] + 1.6, world.lanterns[i][2]], year)
    lastYear = year
  })
  for (const s of SUBJECTS) label('subject', 2, [s.at[0], heightAt(...s.at) + 3.2, s.at[1]], s.name[LANG], `${MANABI}/${s.slug}/`)
  for (const s of FIELDS_OF_STUDY) label('study', 3, [s.at[0], heightAt(...s.at) + 2.4, s.at[1]], s.name[LANG])

  const card = document.querySelector('#post')
  let chosen = -1
  function choose(i) {
    if (i === chosen) return
    chosen = i
    card.href = DIARY + posts[i].p
    card.querySelector('time').textContent = posts[i].d.replaceAll('-', '.')
    card.querySelector('time').dateTime = posts[i].d
    card.querySelector('b').textContent = posts[i].t
  }
  choose(posts.length - 1)
  document.querySelector('#count').textContent = posts.length

  // ---- input ----
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1 }
    pick(e, 44)
  }, { passive: true })
  let picked = -1
  function pick(e, reach) {
    picked = -1
    if (Math.abs(position - 1) > 0.35 || !screenLanterns.length || e.target.closest?.('a, button')) { root.classList.remove('hot'); return }
    let best = reach
    screenLanterns.forEach(([x, y], i) => { const d = Math.hypot(x - e.clientX, y - e.clientY); if (d < best) { best = d; picked = i } })
    if (picked >= 0) choose(picked)
    root.classList.toggle('hot', picked >= 0)
  }
  addEventListener('click', (e) => {
    pick(e, 48)
    // On touch screens the first tap shows the title; the card itself opens the post.
    if (picked >= 0 && matchMedia('(hover: hover)').matches) location.href = DIARY + posts[picked].p
  })

  let screenLanterns = [], shownChapter = -1
  function scrollPosition() {
    const mid = scrollY + innerHeight / 2
    const c = chapters.map((el) => el.offsetTop + el.offsetHeight / 2)
    if (mid <= c[0]) return 0
    for (let i = 0; i < c.length - 1; i++) if (mid < c[i + 1]) return i + ease(0.12, 0.88, (mid - c[i]) / (c[i + 1] - c[i]))
    return c.length - 1
  }

  // ---- frame ----
  let position = scrollPosition(), clock = 0, last = 0, frame = 0, slow = 0, born = 0, shadowKey = ''
  const clockEl = document.querySelector('#clock')
  const near = 1, farPlane = 480
  let shift = small.matches ? [0, 0.3] : [0.24, 0]

  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016)
    if (last && !calm.matches) adapt(now - last)
    last = now
    if (!born) born = now
    clock += calm.matches ? 0 : dt
    const goal = scrollPosition()
    position = calm.matches ? Math.round(goal) : mix(position, goal, 1 - Math.exp(-dt * 4.5))
    if (Math.abs(position - goal) < 0.0004) position = goal
    resize()
    const day = sampleDay(position), cam = sampleCamera(position)
    pointer.sx = mix(pointer.sx, pointer.x, 0.04); pointer.sy = mix(pointer.sy, pointer.y, 0.04)
    const aspect = F.w / F.h
    const intro = calm.matches ? 1 : 1 - Math.pow(1 - clamp((now - born) / 5200), 3)
    const away = sub(cam.eye, cam.at), side = norm(cross([0, 1, 0], away))
    const portrait = clamp((1.25 - aspect) / 0.8)
    const pull = 1 + portrait * 0.42
    const eye = cam.at.map((v, i) => v + away[i] * pull)
    const drift = calm.matches ? 0 : Math.sin(clock * 0.11) * 1.6
    for (let i = 0; i < 3; i++) eye[i] += side[i] * (pointer.sx * 1.8 + drift + (1 - intro) * 16)
    eye[1] += -pointer.sy * 0.9 + (1 - intro) * 12
    eye[1] = Math.max(eye[1], heightAt(eye[0], eye[2]) + 3.2)
    const fov = 2.75, chapterShift = position < 0.5 ? ease(0.05, 0.5, position) : 1
    const proj = new Float32Array([fov / aspect, 0, 0, 0, 0, fov, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0])
    if (aspect > 1.3) proj[0] = Math.min(proj[0], 1.9)
    proj[5] = proj[0] * aspect
    shift = small.matches ? [0, 0.26 * chapterShift] : [0.22 * chapterShift, 0]
    proj[8] = -shift[0]; proj[9] = -shift[1]
    proj[10] = -(farPlane + near) / (farPlane - near); proj[14] = -2 * farPlane * near / (farPlane - near)
    const vp = mul(proj, look(eye, cam.at)), inv = invert(vp)

    const sunUp = Math.max(day.sun[1], 0.07), sd = norm([day.sun[0], sunUp, day.sun[2]])
    const lv = look(sd.map((v) => v * 260), [0, 0, 0]), S = 168
    const lp = new Float32Array([1 / S, 0, 0, 0, 0, 1 / (S * Math.min(1, sd[1] + 0.35)), 0, 0, 0, 0, -2 / 520, 0, 0, 0, -1, 1])
    lp[14] = -1
    const sv = mul(lp, lv)
    const U = {
      ...T, uVP: vp, uInv: inv, uShadowVP: sv, uCam: eye, uSun: day.sun, uSunC: day.sunC, uTop: day.top, uHor: day.hor, uAmb: day.amb,
      uTime: clock, uFog: day.fog, uStars: day.stars, uLamp: day.lamp, uHalf: HALF, uGrid: grid, uShadow: shadowTex, uDepth: F.depth,
      uSlab: day.slab, uSteps: phone ? 26 : 40, uFrame: 0, uRes: [F.w, F.h], uNear: near, uFar: farPlane, uHot: position > 0.6 && position < 1.4 ? chosen : -1
    }

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    const key = sd.map((v) => v.toFixed(3)).join()
    if (key !== shadowKey) {
      shadowKey = key
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT)
      const D = { ...U, uVP: sv, uShadow: undefined, uDepth: undefined }
      use(P.terrainDepth, D); gl.bindVertexArray(terrain); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0)
      for (const [kind, m] of O) { use(P.objectDepth, { ...D, uKind: kind }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms); gl.viewport(0, 0, F.w, F.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    use(P.terrain, U); gl.bindVertexArray(terrain); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0)
    for (const [kind, m] of O) { use(P.object, { ...U, uKind: kind }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
    if (position < 3.6) { use(P.bird, U); gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLES, 0, 6 * 26) }
    gl.depthFunc(gl.LEQUAL); use(P.sky, U); quad(); gl.depthFunc(gl.LESS)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.resolve)
    gl.blitFramebuffer(0, 0, F.w, F.h, 0, 0, F.w, F.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST)

    gl.disable(gl.DEPTH_TEST)
    into(F.scene); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    use(P.glow, U); gl.bindVertexArray(glow); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, posts.length)
    gl.disable(gl.BLEND)
    into(F.cloud); use(P.cloud, U); quad()
    into(F.a1); use(P.down, { uTex: F.scene.t, uStep: [1 / F.w, 1 / F.h], uCut: 1.3 }); quad()
    for (let i = 0; i < 2; i++) {
      into(F.b1); use(P.blur, { uTex: F.a1.t, uStep: [1 / F.a1.w, 0] }); quad()
      into(F.a1); use(P.blur, { uTex: F.b1.t, uStep: [0, 1 / F.a1.h] }); quad()
    }
    into(F.a2); use(P.down, { uTex: F.a1.t, uStep: [1 / F.a1.w, 1 / F.a1.h], uCut: 0 }); quad()
    for (let i = 0; i < 3; i++) {
      into(F.b2); use(P.blur, { uTex: F.a2.t, uStep: [1 / F.a2.w, 0] }); quad()
      into(F.a2); use(P.blur, { uTex: F.b2.t, uStep: [0, 1 / F.a2.h] }); quad()
    }
    into(null)
    use(P.grade, { uTex: F.scene.t, uCloud: F.cloud.t, uB1: F.a1.t, uB2: F.a2.t, uCStep: [1.1 / F.cloud.w, 1.1 / F.cloud.h], uExp: day.exp, uTime: clock, uFade: calm.matches ? 1 : ease(0, 1400, now - born) })
    quad()

    place(vp, eye, day)
    if (++frame === 2) root.classList.add('ready')
  }

  function place(vp, eye, day) {
    const w = canvas.clientWidth, ht = canvas.clientHeight
    const project = ([x, y, z]) => {
      const q = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]
      return [(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / q * 0.5 * w + w / 2, ht / 2 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / q * 0.5 * ht, q]
    }
    const floor = small.matches ? chapters.map((el) => el.firstElementChild.getBoundingClientRect().top - 16) : null
    for (const l of labels) {
      const near = 1 - ease(0.22, 0.42, Math.abs(position - l.chapter))
      let show = near
      if (show > 0) {
        const [x, y, q] = project(l.pos)
        if (q < 0 || x < (small.matches ? 24 : textEdge) || x > w - (small.matches ? 74 : 150) || y < 70 || y > (floor ? floor[l.chapter] : ht - 40)) show = 0
        for (let i = 3; i < 24 && show; i++) {
          const f = i / 25, p = l.pos.map((v, k) => mix(v, eye[k], f))
          if (heightAt(p[0], p[2]) > p[1]) show = 0
        }
        l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      }
      l.el.style.opacity = show
      l.el.style.visibility = show > 0.05 ? 'visible' : 'hidden'
    }
    screenLanterns = Math.abs(position - 1) < 0.4 ? world.lanterns.map(([x, y, z]) => project([x, y + 0.7, z])) : []
    const m = Math.round(day.time * 60 / 2) * 2
    const text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    if (clockEl.textContent !== text) clockEl.textContent = text
    root.style.setProperty('--day', clamp((day.time - 5.4) / 14.8).toFixed(4))
    const now = Math.round(position)
    chapters.forEach((el, i) => el.classList.toggle('on', i === now))
    if (now !== shownChapter) {
      shownChapter = now
      document.querySelectorAll('.languages a').forEach((a) => { a.hash = now ? chapters[now].id : '' })
    }
    document.querySelectorAll('nav a').forEach((a, i) => a.toggleAttribute('data-on', i + 1 === now))
  }

  // Lower the resolution if frames keep taking too long.
  function adapt(ms) {
    if (document.hidden || ms > 250) return
    slow = ms > 26 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 45 && quality > 0.7) { quality = Math.max(0.7, quality * 0.8); slow = 0 }
  }

  let raf = 0
  const loop = (now) => { draw(now); raf = calm.matches ? 0 : requestAnimationFrame(loop) }
  const wake = () => { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop) } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0 } else wake() })
  addEventListener('scroll', wake, { passive: true })
  addEventListener('resize', wake)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = -1; root.classList.add('flat'); root.classList.remove('ready') })
  wake()
}

start().catch((error) => {
  // The page keeps its text and links over a plain backdrop.
  console.warn(error)
  root.classList.add('flat')
})
