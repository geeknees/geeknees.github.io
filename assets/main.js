// ABOUTME: Renders the landscape with WebGL2 and ties the camera, time of day, and labels to scrolling.
import * as GLSL from './shaders.js'
import { HALF, TERRACE, LAKE_LEVEL, SHORE, lattice, buried, lanternShare, trailPoint, lanternLight } from './world.js'
import { sampleCamera, cameraPath, restingCamera, portraitOf, pullOf, lensScale } from './camera.js'
import { MOON, poleHeight, skyMatrix } from './sky.js'
import { models } from './models.js'
import { pose, boatPose } from './life.js'

const LANG = document.documentElement.lang.slice(0, 2)
const DIARY = 'https://nikki.geeknees.com'
const MANABI = 'https://manabi.geeknees.com'
// `at` decides which fields a subject gets. `sign` moves its label to one of them that stays on screen.
const SUBJECTS = [
  { name: { ja: '国語', en: 'Japanese', zh: '国语（日语）' }, slug: 'japanese', at: [37, -19], sign: [36, -9], color: [196, 176, 84] },
  { name: { ja: '算数・数学', en: 'Math', zh: '数学' }, slug: 'math/elementary-math-overview', at: [63, -21], sign: [57, -14], color: [122, 158, 78] },
  { name: { ja: '理科', en: 'Science', zh: '理科' }, slug: 'science', at: [78, -1], sign: [68, 8], color: [92, 138, 92] },
  { name: { ja: '社会', en: 'Social studies', zh: '社会' }, slug: 'social', at: [25, 1], sign: [39, 1], color: [184, 132, 74] },
  { name: { ja: '英語', en: 'English', zh: '英语' }, slug: 'english/elementary-foreign-language-summary', at: [50, 2], color: [214, 196, 92] },
  { name: { ja: '音楽', en: 'Music', zh: '音乐' }, slug: 'music', at: [70, 21], color: [150, 126, 178] },
  { name: { ja: '図工・アート', en: 'Art', zh: '美术' }, slug: 'art', at: [31, 21], sign: [42, 14], color: [196, 104, 98] },
  { name: { ja: '家庭科', en: 'Home economics', zh: '家政' }, slug: 'home-economics', at: [51, 29], color: [212, 190, 160] },
  { name: { ja: '体育', en: 'PE', zh: '体育' }, slug: 'physical-education', at: [50, -9], color: [138, 170, 64] }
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
// Light at each chapter. `p` is the chapter position along the page.
const DAY = [
  { p: 0, time: 5.4, sun: [0.8, 0.13, -0.5], sunC: [3.9, 1.75, 0.8], top: [0.075, 0.13, 0.29], hor: [0.62, 0.36, 0.3], amb: [0.13, 0.16, 0.27], mist: 0.6, fog: 0.0042, stars: 0.12, lamp: 0.38, slab: [6, 21, 0.76, 1], exp: 1.05 },
  { p: 1, time: 7.6, sun: [0.72, 0.42, 0.42], sunC: [2.9, 2.2, 1.5], top: [0.12, 0.25, 0.5], hor: [0.56, 0.57, 0.6], amb: [0.2, 0.25, 0.35], mist: 0.95, fog: 0.0036, stars: 0, lamp: 0.24, slab: [5, 15, 0.5, 0.7], exp: 0.9 },
  { p: 2, time: 12, sun: [-0.42, 0.82, 0.3], sunC: [2.75, 2.5, 2.1], top: [0.12, 0.3, 0.62], hor: [0.55, 0.67, 0.78], amb: [0.24, 0.3, 0.4], mist: 0.3, fog: 0.0028, stars: 0, lamp: 0, slab: [27, 38, 0.36, 0.5], exp: 0.86 },
  { p: 3, time: 16.8, sun: [-0.8, 0.27, -0.42], sunC: [3.9, 1.95, 0.85], top: [0.11, 0.17, 0.36], hor: [0.6, 0.42, 0.36], amb: [0.25, 0.27, 0.4], mist: 0.35, fog: 0.0026, stars: 0, lamp: 0.55, slab: [2, 7, 0.36, 0.3], exp: 1.12 },
  { p: 4, time: 20.2, sun: MOON, sunC: [0.15, 0.21, 0.36], top: [0.008, 0.016, 0.045], hor: [0.035, 0.055, 0.105], amb: [0.025, 0.037, 0.07], mist: 0.35, fog: 0.003, stars: 1, lamp: 1.15, slab: [3, 11, 0.42, 0.5], exp: 1.5 }
]
function sampleDay(p) {
  let i = 0
  while (i < DAY.length - 2 && p > DAY[i + 1].p) i++
  const a = DAY[i], b = DAY[i + 1], f = ease(0, 1, (p - a.p) / (b.p - a.p)), o = {}
  o.moon = p > 3 ? ease(0.5, 0.9, p - 3) : 0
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
// ---- diary posts ----
/** The saved list, and a promise of the list with the newest posts from the diary. A slow or failed diary leaves the saved one. */
function loadPosts() {
  const index = fetch(`${DIARY}/llms.txt`, { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.text() : '')).catch(() => '')
  const saved = fetch(`/assets/posts-${LANG}.json`).then((r) => r.json())
  const newest = Promise.all([saved, index]).then(([saved, text]) => {
    const found = new Map(saved.map((v) => [v.p.toLowerCase(), v]))
    const prefix = LANG === 'ja' ? '/posts/' : `/${LANG}/posts/`
    for (const [, t, p, d] of text.matchAll(/^- \[(.+?)\]\(https:\/\/nikki\.geeknees\.com(\/[^)]+)\) \((\d{4}-\d\d-\d\d)/gm)) if (p.startsWith(prefix)) found.set(p.toLowerCase(), { t, p, d })
    return text ? [...found.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) : saved
  })
  return { saved, newest }
}

/** Builds the land in workers: one builder and a few helpers. `counts` are promises of post lists; the builder takes the longest it knows of when it hangs the lanterns. */
function landscape(options, counts) {
  const workers = []
  return new Promise((resolve, reject) => {
    const hire = () => {
      const w = new Worker('/assets/worker.js', { type: 'module' })
      w.onerror = (e) => reject(new Error(e.message))
      workers.push(w)
      return w
    }
    const builder = hire(), ports = []
    builder.onmessage = (e) => resolve(e.data)
    for (let i = (navigator.hardwareConcurrency || 4) > 5 ? 3 : 2; i > 0; i--) {
      const { port1, port2 } = new MessageChannel()
      hire().postMessage({ port: port1 }, [port1])
      ports.push(port2)
    }
    builder.postMessage({ ...options, ports }, ports)
    for (const count of counts) count.then((list) => builder.postMessage({ posts: list.length }), reject)
  }).finally(() => workers.forEach((w) => w.terminate()))
}
/** Lets the browser draw and answer between two long steps. */
const breathe = () => new Promise((resolve) => setTimeout(resolve))

// ---- trees ----
// Colors for each species in world.js: leaf range, autumn color and how many wear it, bark, and how far the wind bends it.
const LEAVES = [
  { uLeafA: [0.022, 0.05, 0.022], uLeafB: [0.05, 0.085, 0.03], uLeafC: [0.052, 0.074, 0.026], uTurned: 0.12, uBark: [0.09, 0.065, 0.045], uSway: 0.5, uMossy: 0.9, wide: 1.05, tall: 1.15 },
  { uLeafA: [0.02, 0.046, 0.024], uLeafB: [0.05, 0.082, 0.032], uLeafC: [0.055, 0.076, 0.03], uTurned: 0.2, uBark: [0.15, 0.09, 0.058], uSway: 0.3, uMossy: 1, wide: 1.1, tall: 1.05 },
  { uLeafA: [0.026, 0.058, 0.018], uLeafB: [0.07, 0.105, 0.028], uLeafC: [0.09, 0.108, 0.03], uTurned: 0.14, uBark: [0.11, 0.095, 0.075], uSway: 0.65, uMossy: 1, wide: 1.1, tall: 1.05 },
  { uLeafA: [0.07, 0.09, 0.026], uLeafB: [0.14, 0.11, 0.03], uLeafC: [0.2, 0.085, 0.026], uTurned: 0.3, uBark: [0.08, 0.06, 0.045], uSway: 0.9, uMossy: 0.3, wide: 1.05, tall: 1.05 },
  { uLeafA: [0.06, 0.1, 0.028], uLeafB: [0.11, 0.14, 0.04], uLeafC: [0.15, 0.15, 0.045], uTurned: 0.2, uBark: [0.09, 0.07, 0.05], uSway: 1.5, uMossy: 0.6, wide: 1.05, tall: 0.95 },
  { uLeafA: [0.028, 0.058, 0.026], uLeafB: [0.055, 0.088, 0.032], uLeafC: [0.08, 0.09, 0.032], uTurned: 0.2, uBark: [0.22, 0.1, 0.055], uSway: 0.6, uMossy: 0.2, wide: 1.05, tall: 1 },
  { uLeafA: [0.045, 0.085, 0.022], uLeafB: [0.085, 0.13, 0.032], uLeafC: [0.17, 0.1, 0.028], uTurned: 0.14, uBark: [0.29, 0.125, 0.062], uSway: 0.9, uMossy: 0.25, wide: 1.1, tall: 1.15 }
]

async function start() {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL2 is not available')
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  const phone = small.matches || matchMedia('(pointer: coarse)').matches
  const { saved, newest } = loadPosts()
  const patchSize = phone ? 264 : 480
  const building = landscape({ size: phone ? 512 : 768, patch: patchSize, trees: phone ? 6000 : 15000, subjects: SUBJECTS, clear: cameraPath(),
    views: [[1, 1.6], [1, 0.46], [2, 1.6], [3, 1.6], [4, 1.6]].map(([p, aspect]) => restingCamera(p, aspect).eye) }, [saved, newest])
  // Its failure is handled where it is awaited, after the steps that need no land.
  building.catch(() => {})
  await breathe()

  const [fieldX, fieldZ] = TERRACE.at, inField = (x, z, inset) => Math.max(Math.abs(x - fieldX), Math.abs(z - fieldZ)) < TERRACE.half - inset

  // ---- programs and buffers ----
  // All programs start to compile at once, while the workers build the land; their results are read later.
  const parts = new Map()
  function compile(type, src) {
    if (!parts.has(src)) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); parts.set(src, s) }
    return parts.get(src)
  }
  function program(vs, fs) {
    const p = gl.createProgram()
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    return { p, u: {} }
  }
  function finish({ p, u }) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s))].join('\n'))
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i)
      u[a.name] = { at: gl.getUniformLocation(p, a.name), type: a.type }
    }
  }
  const P = {
    terrain: program(GLSL.terrainVS, GLSL.terrainFS), field: program(GLSL.terrainVS, GLSL.fieldFS), mirror: program(GLSL.terrainVS, GLSL.mirrorFS), object: program(GLSL.objectVS, GLSL.objectFS),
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
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, v)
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
  const grid = phone ? 384 : 640
  // A grid of triangles, leaving out the squares that `skip` names.
  function gridMesh(size, skip) {
    const index = new Uint32Array((size - 1) * (size - 1) * 6)
    let k = 0
    for (let j = 0; j < size - 1; j++) for (let i = 0; i < size - 1; i++) {
      if (skip?.(i, j)) continue
      const a = j * size + i
      index[k++] = a; index[k++] = a + size; index[k++] = a + 1; index[k++] = a + 1; index[k++] = a + size; index[k++] = a + size + 1
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.subarray(0, k), gl.STATIC_DRAW)
    return { vao, count: k }
  }
  // The terraces have their own finer mesh, so the wide one leaves a hole there.
  const side = 2 * HALF / (grid - 1)
  const terrain = gridMesh(grid, (i, j) => inField(i * side - HALF, j * side - HALF, 0.8) && inField((i + 1) * side - HALF, (j + 1) * side - HALF, 0.8))
  const field = gridMesh(patchSize)
  // Under the dawn cloud a coarser mesh is enough for them.
  const veiledGrid = patchSize / (phone ? 2 : 3), veiledField = gridMesh(veiledGrid)
  // The mirror in the lake shows the whole land with half the detail.
  const mirrorGrid = grid / 2, mirrorLand = gridMesh(mirrorGrid)
  const blank = gl.createVertexArray()

  function attribute(slot, size, stride, offset, divisor) {
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(slot, divisor)
  }
  function instanced(mesh, items, usage = gl.STATIC_DRAW) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW)
    attribute(0, 4, 7, 0, 0); attribute(1, 3, 7, 4, 0)
    const buffer = gl.createBuffer(), data = new Float32Array(items)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, usage)
    attribute(2, 4, 8, 0, 1); attribute(3, 4, 8, 4, 1)
    return { vao, buffer, data, count: mesh.length / 7, instances: items.length / 8 }
  }
  const shape = models()
  await breathe()
  const { world, clouds } = await building
  const { n, h } = world
  const read = (h, n, half, x, z) => {
    const gx = clamp((x + half) / (2 * half) * (n - 1), 0, n - 1.001), gz = clamp((z + half) / (2 * half) * (n - 1), 0, n - 1.001)
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * n + i
    return h[k] * (1 - u) * (1 - v) + h[k + 1] * u * (1 - v) + h[k + n] * (1 - u) * v + h[k + n + 1] * u * v
  }
  const heightAt = (x, z) => (inField(x, z, 0.5) ? read(world.patch.h, world.patch.n, TERRACE.half, x - fieldX, z - fieldZ) : read(h, n, HALF, x, z))
  for (const k in P) finish(P[k])
  await breathe()
  const bytes = (size, data) => texture(gl.RGBA8, size, size, gl.RGBA, gl.UNSIGNED_BYTE, data, gl.LINEAR, true)
  const T = {
    uHeight: texture(gl.R16F, n, n, gl.RED, gl.FLOAT, h), uNormal: bytes(n, world.normal), uMask: bytes(n, world.mask),
    uDrape: bytes(world.drape.n, world.drape.data)
  }
  const { patch } = world
  const wide = { uGround: T.uHeight, uArea: [0, 0, HALF] }
  const fine = {
    uGround: texture(gl.R16F, patch.n, patch.n, gl.RED, gl.FLOAT, patch.h), uArea: [fieldX, fieldZ, TERRACE.half],
    uNormal: bytes(patch.n, patch.normal), uMask: bytes(patch.n, patch.mask), uPaint: bytes(patch.n, patch.paint), uPlot: bytes(patch.n, patch.plot), uGrid: patch.n
  }
  const grain = new Uint8Array(65536 * 4)
  for (let y = 0, k = 0; y < 256; y++) for (let x = 0; x < 256; x++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) grain[k++] = lattice[((y + b) & 255) * 256 + ((x + a) & 255)] * 255
  T.uGrain = texture(gl.RGBA8, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, grain, gl.NEAREST)
  T.uNoise = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, T.uNoise)
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, clouds.s, clouds.s, clouds.s, 0, gl.RED, gl.UNSIGNED_BYTE, clouds.data)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  await breathe()

  const treeItems = LEAVES.map(() => [])
  for (let i = 0; i < world.trees.length; i += 6) {
    const [x, y, z, s, r, kind] = world.trees.subarray(i, i + 6), { wide: w, tall } = LEAVES[kind]
    treeItems[kind].push(x, y, z, r * 6.28, s * (0.9 + r * 0.25) * w, s * tall, s * (0.9 + r * 0.25) * w, r)
  }
  // The land is ready: take the newest list if it has come, else the saved one. `lamps` follows `posts`, one lantern each.
  let posts = await saved
  const now = await Promise.race([newest, new Promise((resolve) => setTimeout(resolve, 0, posts))])
  if (now.length === world.lanterns.length) posts = now
  const lamps = posts.map((_, i) => { const share = lanternShare(i, posts.length); return { id: i, from: share, to: share, power: 1, at: world.lanterns[i] } })
  const lampItems = () => lamps.flatMap(({ id, power, at: [x, y, z] }) => [x, y, z, id, 0.95 * power, 0.95 * power, 0.95 * power, 0])
  const { sacred, woods, life } = world
  const one = ([x, y, z], turn = 0, size = 1) => [x, y, z, turn, size, size, size, 0]
  // Trees: `all` casts the shadows; `near` and `far` hold only what the camera sees, with a detailed and a light mesh; `below` what the lake mirrors.
  const groves = LEAVES.map((look, i) => ({ look, all: instanced(shape.trees.far[i], treeItems[i]), near: instanced(shape.trees.near[i], treeItems[i], gl.DYNAMIC_DRAW), far: instanced(shape.trees.far[i], treeItems[i], gl.DYNAMIC_DRAW), below: instanced(shape.trees.far[i], treeItems[i], gl.DYNAMIC_DRAW) }))
  let seenFrom = null
  // Where the lake lies on the screen, as [left, bottom, right, top] from -1 to 1, or nothing when it is out of sight.
  const lakeFrame = (vp) => {
    const box = [1, 1, -1, -1]
    for (const [x, z] of SHORE) {
      const [a, b, w] = [0, 1, 3].map((r) => vp[r] * x + vp[4 + r] * LAKE_LEVEL + vp[8 + r] * z + vp[12 + r])
      // The shore runs on behind the camera, so the lake reaches the lower edge of the screen.
      if (w < 1) { box[0] = box[1] = -1; box[2] = 1; continue }
      box[0] = Math.min(box[0], a / w - 0.06); box[1] = Math.min(box[1], b / w - 0.06); box[2] = Math.max(box[2], a / w + 0.06); box[3] = Math.max(box[3], b / w + 0.06)
    }
    const [l, b, r, t] = box.map((v) => clamp(v, -1, 1))
    return r > l && t > b && [l, b, r, t]
  }
  const sides = (vp, [l, b, r, t] = [-1, -1, 1, 1]) => [[1, 0, -l], [-1, 0, r], [1, 1, -b], [-1, 1, t]].map(([s, row, edge]) => { const p = [0, 1, 2, 3].map((c) => edge * vp[c * 4 + 3] + s * vp[c * 4 + row]), l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l) })
  const outside = (planes, x, y, z) => planes.some((p) => p[0] * x + p[1] * y + p[2] * z + p[3] < -10)
  function sortTrees(vp, eye, mirrored, frame, veiled) {
    // The margin of the test covers small movements, so a resting camera reuses the last result.
    const view = [...eye, vp[3] * 60, vp[7] * 60, vp[11] * 60, vp[0] * 60, mirrored ? 9 : 0, veiled ? 9 : 0]
    if (seenFrom?.every((v, i) => Math.abs(v - view[i]) < 1.5)) return
    seenFrom = view
    const planes = sides(vp), under = mirrored && sides(mirrored, frame)
    for (const { all: { data }, near, far, below } of groves) {
      let a = 0, b = 0, c = 0
      for (let i = 0; i < data.length; i += 8) {
        const x = data[i], y = data[i + 1] + 2.5, z = data[i + 2]
        // Every third tree is enough for the image of the far woods.
        if (under && (x - eye[0]) ** 2 + (z - eye[2]) ** 2 < (i % 24 ? 55 * 55 : Infinity) && !outside(under, x, y, z)) { for (let k = 0; k < 8; k++) below.data[c * 8 + k] = data[i + k]; c++ }
        if (outside(planes, x, y, z) || (veiled && buried(x, y + 1.5 * data[i + 5], z))) continue
        const close = (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2 < 58 * 58, into = close ? near.data : far.data, at = close ? a++ : b++
        for (let k = 0; k < 8; k++) into[at * 8 + k] = data[i + k]
      }
      near.instances = a; far.instances = b; below.instances = c
      for (const m of [near, far, below]) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.instances * 8) }
    }
  }
  // Still things: the kind for the shader, and the mesh. The lake mirrors only the large ones.
  const large = [
    [1, instanced(shape.house, world.houses.flatMap(([x, y, z, a, w, t, d]) => [x, y, z, a, w * 1.25, t * 1.25, d * 1.25, 0]))],
    [2, instanced(shape.lantern, lampItems())],
    // The great cedar of the mountain is the largest of the old ones.
    [1, instanced(shape.giant, [...one(sacred.sugi, 0.4, 1.12), ...woods.giants.flat()])]
  ]
  const O = [
    ...large, [1, instanced(shape.rock, sacred.rocks.flat())], [1, instanced(shape.shrine, one(sacred.shrine, 0.35, 1.15))],
    [1, instanced(shape.boulder, woods.boulders.flat())], [1, instanced(shape.log, woods.logs.flat())],
    [1, instanced(shape.crag, one(sacred.crag, 0.3))],
    // The same rock, flattened into the wolf's ledge.
    [1, instanced(shape.crag, [sacred.ledge[0] - 0.2, sacred.ledge[1] - 0.9, sacred.ledge[2], 0, 0.9, 0.3, 0.75, 0])]
  ]
  // Moving things: poses are written into the buffer on every frame.
  const top = sacred.crag
  const movers = Object.entries(shape.animals).map(([kind, { mesh, pivot }]) => {
    const list = life.animals.filter((a) => a.kind === kind)
    const count = kind === 'boat' || kind === 'tengu' ? 1 : list.length
    return { kind, list, own: { uPivot: pivot }, m: instanced(mesh, new Array(count * 8).fill(0), gl.DYNAMIC_DRAW) }
  })
  function move() {
    for (const { kind, list, m } of movers) {
      const put = (i, p, y, scale) => m.data.set([p.x, y, p.z, p.yaw, scale, p.pitch, p.look, p.leg || 0], i * 8)
      if (kind === 'boat') { const p = boatPose(life.boat, clock); put(0, p, p.y, 1.05) }
      else if (kind === 'tengu') put(0, { x: top[0] + 0.23, z: top[2] - 0.07, yaw: 0.5, pitch: 0.04 * Math.sin(clock * 0.5), look: 0.5 * Math.sin(clock * 0.13) }, top[1] + 3.02, 1.25)
      else list.forEach((a, i) => { const p = pose(a, clock); put(i, p, kind === 'duck' ? a.from[1] + 0.015 * Math.sin(clock * 1.1 + i) : kind === 'wolf' ? a.from[1] - 0.01 : heightAt(p.x, p.z) - 0.02, a.scale) })
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data)
    }
  }
  const glow = gl.createVertexArray()
  gl.bindVertexArray(glow)
  const glowBuffer = gl.createBuffer(), glowItems = () => new Float32Array(lamps.flatMap(({ id, power, at: [x, y, z] }) => [x, y + 0.75, z, id, power]))
  gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, glowItems(), gl.STATIC_DRAW)
  attribute(0, 3, 5, 0, 1); attribute(1, 1, 5, 3, 1); attribute(2, 1, 5, 4, 1)

  // Posts that come after the land is built get their lanterns without a jump: the others move a little along the trail to make room, and the new ones brighten.
  let moving = 1
  function welcome(list) {
    const key = (post) => post.p.toLowerCase(), before = new Map(posts.map((post, i) => [key(post), lamps[i]])), shown = posts[chosen], newestShown = chosen === posts.length - 1
    let id = lamps.length
    const next = list.map((post, i) => {
      const to = lanternShare(i, list.length), old = before.get(key(post))
      return old ? Object.assign(old, { from: old.to, to }) : { id: id++, from: to, to, power: 0, fresh: true, at: [0, 0, 0] }
    })
    if (id > lamps.length || posts.some((post, i) => key(post) !== key(list[i]))) moving = 0
    lamps.splice(0, lamps.length, ...next)
    posts = list
    chosen = picked = -1
    choose(newestShown ? posts.length - 1 : posts.findIndex((post) => key(post) === key(shown)))
    tell()
    wake()
  }
  // The part of the ground where lanterns shine, as columns and rows of the mask.
  const lampArea = [-92, 2, -58, -2].map((v) => Math.round((v + HALF) / (2 * HALF) * (n - 1)))
  function moveLamps(dt) {
    moving = calm.matches ? 1 : Math.min(1, moving + dt / 2.6)
    const f = ease(0, 1, moving), [x0, x1, z0, z1] = lampArea, w = x1 - x0, ht = z1 - z0
    const light = new Uint8Array(n * n), part = new Uint8Array(w * ht * 4)
    for (const lamp of lamps) {
      const [x, z] = trailPoint(mix(lamp.from, lamp.to, f))
      if (lamp.fresh) lamp.power = f
      lamp.at = [x, read(h, n, HALF, x, z), z]
      lanternLight(light, n, x, z, lamp.power)
    }
    for (let j = 0, o = 0; j < ht; j++) for (let i = 0; i < w; i++, o += 4) {
      const k = (j + z0) * n + i + x0
      part[o] = world.mask[k * 4]; part[o + 1] = world.mask[k * 4 + 1]; part[o + 2] = world.mask[k * 4 + 2]; part[o + 3] = light[k]
    }
    gl.bindTexture(gl.TEXTURE_2D, T.uMask)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, z0, w, ht, gl.RGBA, gl.UNSIGNED_BYTE, part)
    gl.generateMipmap(gl.TEXTURE_2D)
    const mesh = large[1][1], items = lampItems()
    mesh.instances = lamps.length
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(items), gl.DYNAMIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer); gl.bufferData(gl.ARRAY_BUFFER, glowItems(), gl.DYNAMIC_DRAW)
    shadowKey = ''
  }

  // ---- render targets ----
  const shadowTex = texture(gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  const shadowFB = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0)
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)

  const colorFormat = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]
  const samples = Math.min(2, gl.getParameter(gl.MAX_SAMPLES))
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
      for (const k of ['scene', 'mirror', 'cloud', 'a1', 'b1', 'a2', 'b2']) { gl.deleteTexture(F[k].t); gl.deleteFramebuffer(F[k].fb) }
      gl.deleteTexture(F.depth); for (const k of ['rc', 'rd', 'mc', 'md']) gl.deleteRenderbuffer(F[k])
      gl.deleteFramebuffer(F.ms); gl.deleteFramebuffer(F.mirrorDraw); gl.deleteFramebuffer(F.resolve)
    }
    canvas.width = w; canvas.height = ht
    F = { w, h: ht, scene: target(w, ht) }
    F.depth = texture(gl.DEPTH_COMPONENT24, w, ht, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST)
    F.resolve = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.resolve)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.scene.t, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, F.depth, 0)
    const s = (v, d) => Math.max(2, Math.round(v / d))
    const surface = (color, depth, w, ht, samples) => {
      const fb = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      for (const [k, format, at] of [[color, colorFormat[0], gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        F[k] = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, F[k])
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, ht)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, F[k])
      }
      return fb
    }
    F.ms = surface('rc', 'rd', w, ht, samples)
    F.mirror = target(s(w, 2), s(ht, 2)); F.mirrorDraw = surface('mc', 'md', F.mirror.w, F.mirror.h, 0)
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
    return labels.at(-1)
  }
  const years = new Map()
  /** Writes the number of posts, and marks the first lantern of some years. */
  function tell() {
    document.querySelector('#count').textContent = posts.length
    let lastYear = ''
    posts.forEach((post, i) => {
      const year = post.d.slice(0, 4)
      if (year !== lastYear && ['2015', '2019', '2023', '2026'].includes(year)) {
        if (!years.has(year)) years.set(year, label('year', 1, [0, 0, 0], year))
        years.get(year).lamp = lamps[i]
      }
      lastYear = year
    })
  }
  tell()
  SUBJECTS.forEach((s, i) => label('subject', 2, [world.signs[i][0], heightAt(...world.signs[i]) + 3.2, world.signs[i][1]], s.name[LANG], `${MANABI}/${s.slug}/`))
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

  // ---- input ----
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
  addEventListener('pointermove', (e) => {
    busyUntil = performance.now() + 300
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
  let position = scrollPosition(), clock = 0, last = 0, frame = 0, slow = 0, skipped = false, busyUntil = 0, born = 0, shadowKey = ''
  const clockEl = document.querySelector('#clock')
  const near = 1, farPlane = 480
  let shift = small.matches ? [0, 0.3] : [0.24, 0]

  let poleKey = '', poleAt = 0
  function pole(aspect) {
    const key = `${aspect.toFixed(3)} ${small.matches}`
    if (key !== poleKey) { poleKey = key; poleAt = small.matches ? poleHeight(aspect, 0.26, 0.7) : poleHeight(aspect, 0) }
    return poleAt
  }
  const grounded = (mesh) => { gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0) }

  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016)
    if (last && !calm.matches) adapt(now - last, skipped)
    last = now; skipped = false
    if (!born) born = now
    clock += calm.matches ? 0 : dt
    const goal = scrollPosition()
    position = calm.matches ? Math.round(goal) : mix(position, goal, 1 - Math.exp(-dt * 4.5))
    if (Math.abs(position - goal) < 0.0004) position = goal
    if (moving < 1) moveLamps(dt)
    resize()
    const aspect = F.w / F.h, portrait = portraitOf(aspect)
    const day = sampleDay(position), cam = sampleCamera(position, portrait)
    const follow = 1 - Math.exp(-dt * 2.45)
    pointer.sx = mix(pointer.sx, pointer.x, follow); pointer.sy = mix(pointer.sy, pointer.y, follow)
    const intro = calm.matches ? 1 : 1 - Math.pow(1 - clamp((now - born) / 5200), 3)
    const away = sub(cam.eye, cam.at), side = norm(cross([0, 1, 0], away))
    const pull = pullOf(portrait)
    const eye = cam.at.map((v, i) => v + away[i] * pull)
    const drift = calm.matches ? 0 : Math.sin(clock * 0.11) * 1.6
    for (let i = 0; i < 3; i++) eye[i] += side[i] * (pointer.sx * 1.8 + drift + (1 - intro) * 16)
    eye[1] += -pointer.sy * 0.9 + (1 - intro) * 12
    eye[1] = Math.max(eye[1], heightAt(eye[0], eye[2]) + 3.2)
    const chapterShift = position < 0.5 ? ease(0.05, 0.5, position) : 1, [sx, sy] = lensScale(cam.lens, aspect)
    const proj = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0])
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
      ...T, ...wide, uVP: vp, uInv: inv, uShadowVP: sv, uCam: eye, uSun: day.sun, uSunC: day.sunC, uTop: day.top, uHor: day.hor, uAmb: day.amb,
      uTime: clock, uFog: day.fog, uMist: day.mist, uVeil: 1 - ease(0.35, 0.85, position), uStars: day.stars, uLamp: day.lamp, uMoon: day.moon, uSky: skyMatrix(pole(aspect), clock), uHalf: HALF, uGrid: grid, uShadow: shadowTex, uDepth: F.depth, uMirror: F.mirror.t,
      uSlab: day.slab, uSteps: phone ? 26 : 40, uFrame: 0, uRes: [F.w, F.h], uNear: near, uFar: farPlane, uHot: position > 0.6 && position < 1.4 ? lamps[chosen].id : -1
    }

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    const key = sd.map((v) => v.toFixed(3)).join()
    if (key !== shadowKey) {
      shadowKey = key
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT)
      const D = { ...U, uVP: sv, uShadow: undefined, uDepth: undefined }
      use(P.terrainDepth, D); grounded(terrain); use(P.terrainDepth, { ...D, ...fine }); grounded(field)
      for (const [kind, m, own] of [...groves.map((g) => [0, g.all, g.look]), ...O]) { use(P.objectDepth, { ...D, ...own, uKind: kind }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
    }

    move()
    const lake = lakeFrame(vp), mirrored = lake && mul(vp, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * LAKE_LEVEL, 0, 1])
    const veiled = U.uVeil > 0.99
    sortTrees(vp, eye, mirrored, lake, veiled)
    if (!mirrored) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.mirror.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) } else {
      const M = { ...U, uVP: mirrored, uCam: [eye[0], 2 * LAKE_LEVEL - eye[1], eye[2]], uFog: day.fog * 0.6, uLamp: day.lamp * 0.62, uMirror: undefined }
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.mirrorDraw); gl.viewport(0, 0, F.mirror.w, F.mirror.h)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const [l, b, r, t] = lake.map((v, i) => Math.round((v * 0.5 + 0.5) * (i % 2 ? F.mirror.h : F.mirror.w)))
      gl.enable(gl.SCISSOR_TEST); gl.scissor(l, b, r - l, t - b)
      for (const [kind, m, own] of [...large, ...groves.map((g) => [0, g.below, g.look]), ...movers.filter((v) => v.kind === 'boat').map((v) => [3, v.m, v.own])]) { use(P.object, { ...M, ...own, uKind: kind }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
      use(P.mirror, { ...M, uGrid: mirrorGrid }); grounded(mirrorLand)
      gl.disable(gl.SCISSOR_TEST)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.mirrorDraw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.mirror.fb)
      gl.blitFramebuffer(0, 0, F.mirror.w, F.mirror.h, 0, 0, F.mirror.w, F.mirror.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms); gl.viewport(0, 0, F.w, F.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // Things that hide the ground come first, so the costly ground is shaded only where it shows.
    for (const [kind, m, own] of [...O, ...groves.map((g) => [0, g.near, g.look]), ...groves.map((g) => [0, g.far, g.look])]) { use(P.object, { ...U, ...own, uKind: kind }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
    for (const { own, m } of movers) { use(P.object, { ...U, ...own, uKind: 3 }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances) }
    use(P.field, { ...U, ...fine, uGrid: veiled ? veiledGrid : fine.uGrid }); grounded(veiled ? veiledField : field); use(P.terrain, U); grounded(terrain)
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
    // A still scene draws only once, so it is ready at once.
    if (++frame === (calm.matches ? 1 : 2)) root.classList.add('ready')
  }

  function place(vp, eye, day) {
    const w = canvas.clientWidth, ht = canvas.clientHeight
    const project = ([x, y, z]) => {
      const q = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]
      return [(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / q * 0.5 * w + w / 2, ht / 2 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / q * 0.5 * ht, q]
    }
    const floor = small.matches ? chapters.map((el) => el.firstElementChild.getBoundingClientRect().top - 16) : null
    for (const l of labels) {
      if (l.lamp) { const [x, y, z] = l.lamp.at; l.pos = [x, y + 1.6, z] }
      const near = 1 - ease(0.22, 0.42, Math.abs(position - l.chapter))
      let show = near
      if (show > 0) {
        const [x, y, q] = project(l.pos)
        if (q < 0 || x < (small.matches ? 24 : textEdge) || x > w - (small.matches ? 74 : 150) || y < 70 || y > (floor ? floor[l.chapter] : ht - 40)) show = 0
        if (floor && show) {
          // On narrow screens the whole word must fit, and keep clear of the clock.
          const end = x + l.el.scrollWidth, time = clockEl.getBoundingClientRect()
          if (end > w - 6 || (end > time.left - 6 && y > time.top - 8 && y - 46 < time.bottom + 8)) show = 0
        }
        for (let i = 3; i < 24 && show; i++) {
          const f = i / 25, p = l.pos.map((v, k) => mix(v, eye[k], f))
          if (heightAt(p[0], p[2]) > p[1]) show = 0
        }
        l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      }
      l.el.style.opacity = show
      l.el.style.visibility = show > 0.05 ? 'visible' : 'hidden'
    }
    screenLanterns = Math.abs(position - 1) < 0.4 ? lamps.map(({ at: [x, y, z] }) => project([x, y + 0.7, z])) : []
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

  // While nobody scrolls or points and the camera has settled, only the slow wind moves, and 30 frames a second are enough.
  const PACE = 30
  const resting = (now) => now > busyUntil && now - born > 5600 && position === scrollPosition() && Math.hypot(pointer.x - pointer.sx, pointer.y - pointer.sy) < 0.004

  // Lower the resolution if frames keep taking too long. `paced` marks a frame that waited on purpose.
  function adapt(ms, paced) {
    if (document.hidden || ms > 250) return
    slow = ms > (paced ? 45 : 26) ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 45 && quality > 0.7) { quality = Math.max(0.7, quality * 0.8); slow = 0 }
  }

  let raf = 0
  const loop = (now) => {
    // The first frame after a pause is always drawn. The margin keeps 60, 120, and 144 Hz screens near 30.
    if (last && now - last < PACE && resting(now)) skipped = true
    else draw(now)
    raf = calm.matches ? 0 : requestAnimationFrame(loop)
  }
  const wake = () => { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop) } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0 } else wake() })
  addEventListener('scroll', () => { busyUntil = performance.now() + 300; wake() }, { passive: true })
  addEventListener('resize', wake)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = -1; root.classList.add('flat'); root.classList.remove('ready') })
  wake()
  newest.then((list) => { if (list !== posts) welcome(list) })
}

start().catch((error) => {
  // The page keeps its text and links over a plain backdrop.
  console.warn(error)
  root.classList.add('flat')
})
