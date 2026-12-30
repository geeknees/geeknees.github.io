// ABOUTME: Generates the landscape data: heights, normals, masks, and object placement.
// ABOUTME: Everything is deterministic, so the scene looks the same on every visit.

export const HALF = 160
export const MOUNTAIN = [-45, -50]
export const FIELD = [50, 6]
export const LAKE = [-12, 70]
export const LAKE_LEVEL = 1.5
/** The one wind that moves trees, rice, water, and clouds. */
export const WIND = [0.928, 0.371]
/** The terraces get their own finer ground, in a square with this center and half width. */
export const TERRACE = { at: [50, 6], half: 45 }
/** How much higher the dawn cloud stands over the highest terraces than elsewhere. */
export const SWELL = 4.5
/** The rock that stands in front of the first scene. */
export const ROCK = [23, 51]
/** Whatever stays under this height, this near the terraces, and this far from the rock lies deep inside the dawn cloud. */
export const BURIED = { below: 17, within: 52, clear: 12 }
export const buried = (x, top, z) => top < BURIED.below && flat(x - FIELD[0], z - FIELD[1]) < BURIED.within && flat(x - ROCK[0], z - ROCK[1]) > BURIED.clear
export const RICE = 0, PADDY = 1, POND = 2
const STEP = 1

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 256 x 256 random values from 0 to 1. The shaders read the same table. */
export const lattice = new Float32Array(65536)
{
  const r = rng(20150613)
  for (let i = 0; i < 65536; i++) lattice[i] = r()
}
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y)
  let fx = x - xi, fy = y - yi
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8
  const a = lattice[y0 + x0], b = lattice[y0 + x1], c = lattice[y1 + x0], d = lattice[y1 + x1]
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
function fbm(x, y, oct) {
  let s = 0, a = 0.5
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, y)
    const t = x * 1.62 - y * 1.21 + 17.3
    y = x * 1.21 + y * 1.62 + 9.1
    x = t
    a *= 0.5
  }
  return s
}
function ridged(x, y, oct) {
  let s = 0, a = 0.55, w = 1
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise(x, y) * 2 - 1)
    n *= n * w
    w = Math.min(1, n * 1.9)
    s += n * a
    const t = x * 1.62 - y * 1.21 + 31.7
    y = x * 1.21 + y * 1.62 + 5.3
    x = t
    a *= 0.5
  }
  return s
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const mix = (a, b, t) => a + (b - a) * t
/** Math.hypot for two numbers, to the last bit, but much faster. The land grows from tiny differences, so the rounding matters. */
function flat(x, z) {
  x = x < 0 ? -x : x; z = z < 0 ? -z : z
  const long = x > z ? x : z
  if (long === 0) return 0
  const part = (x > z ? z : x) / long
  return Math.sqrt(1 + part * part) * long
}

function spline(points, count) {
  const out = []
  const n = points.length - 1
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * n, k = Math.min(n - 1, Math.floor(t)), f = t - k
    const p = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(n, k + 2)]]
    out.push([0, 1].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * f
      + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * f * f
      + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * f * f * f)))
  }
  return out
}

/** The diary trail zigzags up the south face, so every lantern faces the viewer. */
const TRAIL = Array.from({ length: 501 }, (_, i) => {
  const t = i / 500
  const a = Math.PI / 2 - 0.05 + 0.86 * (1 - 0.25 * t) * Math.sin(t * Math.PI * 6.5 + 0.4)
  const d = mix(41, 2.5, Math.pow(t, 0.92))
  return [MOUNTAIN[0] + Math.cos(a) * d, MOUNTAIN[1] + Math.sin(a) * d]
})
const TRAIL_LENGTH = [0]
for (let i = 1; i < TRAIL.length; i++) TRAIL_LENGTH.push(TRAIL_LENGTH[i - 1] + Math.hypot(TRAIL[i][0] - TRAIL[i - 1][0], TRAIL[i][1] - TRAIL[i - 1][1]))
/** How far up the trail lantern `i` of `count` hangs, from 0 to 1. */
export const lanternShare = (i, count) => 0.015 + 0.97 * (count > 1 ? i / (count - 1) : 1)
/** The place of a lantern that far up the trail, as x, z. */
export function trailPoint(share) {
  const d = TRAIL_LENGTH[500] * share
  let k = 1
  while (k < 500 && TRAIL_LENGTH[k] < d) k++
  const f = (d - TRAIL_LENGTH[k - 1]) / (TRAIL_LENGTH[k] - TRAIL_LENGTH[k - 1])
  return [mix(TRAIL[k - 1][0], TRAIL[k][0], f), mix(TRAIL[k - 1][1], TRAIL[k][1], f)]
}

/** Calls `write` with the index and distance of every cell in a square around x, z. */
function splat(n, x, z, radius, write) {
  const cell = (2 * HALF) / (n - 1), gx = (x + HALF) / cell, gz = (z + HALF) / cell, gr = radius / cell
  for (let j = Math.max(0, Math.ceil(gz - gr)); j <= Math.min(n - 1, gz + gr); j++) for (let i = Math.max(0, Math.ceil(gx - gr)); i <= Math.min(n - 1, gx + gr); i++) write(j * n + i, flat(i - gx, j - gz) * cell)
}
/** Adds the light of a lantern or a house to the ground around it. */
function shine(glow, n, x, z, radius, power) {
  splat(n, x, z, radius, (k, d) => { const f = 1 - d / radius; glow[k] = Math.min(255, glow[k] + f * f * 255 * power) })
}
/** The light of a lantern on the ground. A new one brightens as `power` goes from 0 to 1. */
export const lanternLight = (glow, n, x, z, power = 1) => shine(glow, n, x, z, 3.6, 0.8 * power)

const RIVERS = [
  [[-158, 22], [-118, 40], [-86, 34], [-58, 52], [-34, 60], LAKE],
  [[24, -158], [30, -110], [8, -72], [14, -34], [2, 2], [10, 34], [-4, 54], LAKE],
  [[158, 66], [118, 82], [84, 66], [50, 76], [22, 66], LAKE]
]

/** How far the shore lies from the middle of the lake in the direction `a`. */
const shoreAt = (a) => 17 + 3.5 * Math.sin(a * 2 + 1) + 2 * Math.sin(a * 5 + 2)
/** Points around the lake, a little outside its uneven shore. */
export const SHORE = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 2 * Math.PI, d = shoreAt(a) + 2; return [LAKE[0] + Math.cos(a) * d, LAKE[1] + Math.sin(a) * d] })

/** 1 near a point and 0 from `to` on. */
const around = (dx, dz, from, to) => { const square = dx * dx + dz * dz; return square > to * to ? 0 : 1 - smooth(from, to, flat(dx, dz)) }

/** Large shapes, before erosion: a ring of ridges, one tall mountain, and a low basin for the fields and the lake. Rows `from` to `to` of a grid `n` wide. */
export function rawLand(n, from = 0, to = n) {
  const cell = (2 * HALF) / (n - 1), h = new Float32Array(n * (to - from))
  for (let j = from, k = 0; j < to; j++) {
    const z = j * cell - HALF, amp = mix(33, 15, smooth(0, 100, z))
    for (let i = 0; i < n; i++, k++) {
      const x = i * cell - HALF
      const wx = x + 16 * (fbm(x * 0.021 + 4, z * 0.021, 3) - 0.44), wz = z + 16 * (fbm(x * 0.021, z * 0.021 + 40, 3) - 0.44)
      const rg = ridged(wx * 0.0175 + 3.1, wz * 0.0175 + 8.2, 6)
      const basin = Math.max(around(x - FIELD[0], z - FIELD[1], 34, 70), around(x - LAKE[0], z - LAKE[1], 18, 58), around(x - 16, z - 104, 14, 52), around(x + 24, z - 22, 14, 50), 0.8 * around(x + 84, z - 40, 10, 46))
      const mx = wx - MOUNTAIN[0], mz = wz - MOUNTAIN[1], dm = flat(mx, mz)
      const cone = 43 * Math.exp(-Math.pow(dm / 27, 1.3))
      h[k] = 3 + fbm(x * 0.05, z * 0.05, 4) * 5 + (basin < 1 ? Math.pow(rg, 1.25) * amp * (1 - basin) * smooth(20, 66, dm) : 0) + cone * (0.8 + rg * 0.34)
    }
  }
  return h
}

function erode(h, n, drops, r) {
  for (let d = 0; d < drops; d++) {
    let x = r() * (n - 3) + 1, y = r() * (n - 3) + 1, dx = 0, dy = 0, speed = 1, water = 1, sediment = 0
    let u = x - (x | 0), v = y - (y | 0), i = (y | 0) * n + (x | 0)
    for (let s = 0; s < 42; s++) {
      const a = h[i], b = h[i + 1], c = h[i + n], e = h[i + n + 1]
      const U = 1 - u, V = 1 - v
      const gx = (b - a) * V + (e - c) * v, gy = (c - a) * U + (e - b) * u
      const here = a * U * V + b * u * V + c * U * v + e * u * v
      dx = dx * 0.1 - gx * 0.9
      dy = dy * 0.1 - gy * 0.9
      const l = flat(dx, dy)
      if (l < 1e-6) break
      dx /= l; dy /= l
      x += dx; y += dy
      if (x < 1 || y < 1 || x >= n - 2 || y >= n - 2) break
      const xj = x | 0, yj = y | 0, p = x - xj, q = y - yj, j = yj * n + xj
      const next = h[j] * (1 - p) * (1 - q) + h[j + 1] * p * (1 - q) + h[j + n] * (1 - p) * q + h[j + n + 1] * p * q
      const diff = next - here
      const cap = (diff < -0.012 ? -diff : 0.012) * speed * water * 5
      let change
      if (sediment > cap || diff > 0) {
        change = diff > 0 ? (diff < sediment ? diff : sediment) : (sediment - cap) * 0.25
        sediment -= change
      } else {
        const take = (cap - sediment) * 0.28
        change = -(take < -diff ? take : -diff)
        sediment -= change
      }
      const left = change * U, right = change * u
      h[i] = a + left * V
      h[i + 1] = b + right * V
      h[i + n] = c + left * v
      h[i + n + 1] = e + right * v
      const fast = speed * speed - diff * 3
      speed = fast > 0 ? Math.sqrt(fast) : 0
      water *= 0.985
      i = j; u = p; v = q
    }
  }
}

// A few houses, each where the land asks for one: by the lake shore, and at the foot of the fields.
const LAKE_HOUSES = [[14, 78], [17, 81], [-36, 62]]
const FIELD_HOUSES = [[20, 30], [24.5, 33.5]]

/** Distance to the nearest water, and the level of that water, for each cell. */
export function waterways(n) {
  const cell = (2 * HALF) / (n - 1), toGrid = (w) => (w + HALF) / cell
  const river = new Float32Array(n * n).fill(99), level = new Float32Array(n * n)
  // Nothing asks for a distance above FAR, so cells beyond it keep 99.
  const FAR = 17
  const riverLines = RIVERS.map((points) => spline(points, 260))
  for (const line of riverLines) {
    let along = 0
    for (let p = line.length - 1; p >= 0; p--) {
      if (p < line.length - 1) along += Math.hypot(line[p][0] - line[p + 1][0], line[p][1] - line[p + 1][1])
      const y = LAKE_LEVEL + Math.max(0, along - 20) * 0.03, wide = 0.5 * Math.sin(along * 0.13)
      const gx = toGrid(line[p][0]), gz = toGrid(line[p][1]), gr = FAR / cell
      for (let j = Math.max(0, Math.ceil(gz - gr)); j <= Math.min(n - 1, gz + gr); j++) for (let i = Math.max(0, Math.ceil(gx - gr)); i <= Math.min(n - 1, gx + gr); i++) {
        const a = i - gx, b = j - gz, k = j * n + i, near = (river[k] + wide) / cell, square = a * a + b * b
        // Most cells already know a nearer point: a square root is needed only for the others.
        if (square > near * near * 1.000001) continue
        const d = flat(a, b) * cell - wide
        if (d < river[k]) { river[k] = d; level[k] = y }
      }
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell - HALF, z = j * cell - HALF, a = x - LAKE[0], b = z - LAKE[1], square = a * a + b * b, k = j * n + i
    if (square > (23 + FAR) ** 2) continue
    const d = flat(a, b) - shoreAt(Math.atan2(b, a)) - 4 * (noise(x * 0.12, z * 0.12) - 0.5) + 1.5
    if (d < river[k]) { river[k] = d; level[k] = LAKE_LEVEL }
  }
  return { river, level, riverLines }
}

/** The whole landscape at once. The worker runs the same steps, with helpers and with the number of posts coming last. */
export function buildWorld(options) {
  const land = carveLand(options)
  return plantWorld(land, { normal: surface(land.h, land.n), patch: joinPatch([terraceRows(patchJob(land))]) })(options.posts)
}

/** Builds the ground before anything grows on it. `raw` and `water` may be made elsewhere beforehand. */
export function carveLand({ size: n, raw: h = rawLand(n), water: { river, level, riverLines } = waterways(n), patch: patchSize = 448, trees: treeCount, subjects, clear = [], views = [] }) {
  const r = rng(7)
  const cell = (2 * HALF) / (n - 1)
  const toGrid = (w) => (w + HALF) / cell
  const trail = new Float32Array(n * n).fill(99)

  erode(h, n, Math.round(n * n * 0.16), r)

  // Terraced fields follow the contours of the slope, so they are cut from height rather than drawn as shapes.
  const farmed = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // Behind the fields the ground rises to meet them, so the terraces lie on a mountainside.
    const x = i * cell - HALF, z = j * cell - HALF, k = j * n + i, a = (x - FIELD[0]) * 0.92, b = z - FIELD[1], d = flat(a, b)
    if (d < 76) h[k] += upper(x, z) * Math.max(0, hill(x, z) + 2.4 * (fbm(x * 0.09, z * 0.09, 3) - 0.44) - h[k]) * (1 - smooth(40, 76, d))
  }
  const low = blurred(h, n, cell), fields = terraces(subjects, broad(low))
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, f = fields.at(i * cell - HALF, j * cell - HALF)
      if (!f) continue
      farmed[k] = f.keep * smooth(3, 6, river[k])
      h[k] = mix(h[k], f.y, farmed[k])
    }
  }

  // Cut the river beds and the lake into the finished ground.
  const water = new Float32Array(n * n)
  for (let k = 0; k < n * n; k++) {
    const d = river[k]
    if (d > 16) continue
    const bank = level[k] + smooth(1.4, 3.2, d) * 0.7
    h[k] = mix(bank, Math.max(h[k], level[k] + 0.4), smooth(2.6, 15, d))
    water[k] = 1 - smooth(1.2, 1.9, d)
    if (water[k] > 0.5) h[k] = level[k]
  }

  const heightAt = reader(h, n)

  for (const [x, z] of TRAIL) splat(n, x, z, 3, (k, d) => { if (d < trail[k]) trail[k] = d })

  const houses = []
  for (const [x, z] of [...LAKE_HOUSES, ...FIELD_HOUSES]) {
    if (river[Math.round(toGrid(z)) * n + Math.round(toGrid(x))] < 2.6) continue
    const s = 0.8 + r() * 0.35
    houses.push([x, heightAt(x, z) - 0.15, z, r() * 3.14, 1.7 * s, 1.0 * s, 1.15 * s])
  }

  const glow = new Uint8Array(n * n)
  houses.forEach(([x, , z]) => shine(glow, n, x, z, 4.2, 0.55))

  const mask = new Uint8Array(n * n * 4)
  for (let k = 0; k < n * n; k++) {
    mask[k * 4] = (1 - smooth(0.35, 1.0, trail[k])) * 255
    mask[k * 4 + 2] = water[k] * 255
    mask[k * 4 + 3] = glow[k]
  }
  return { n, h, r, river, riverLines, trail, farmed, houses, mask, low, plots: fields.plots, patchSize, treeCount, subjects, clear, views }
}

/** Height at any place, from the wide grid. */
const reader = (h, n) => (x, z) => {
  const gx = clamp((x + HALF) / (2 * HALF / (n - 1)), 0, n - 1.001), gz = clamp((z + HALF) / (2 * HALF / (n - 1)), 0, n - 1.001)
  const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * n + i
  return h[k] * (1 - u) * (1 - v) + h[k + 1] * u * (1 - v) + h[k + n] * (1 - u) * v + h[k + n + 1] * u * v
}

/** Adds what stands and grows on the land. All that depends on the lanterns waits in the returned function, which takes their number.
 * `clear` holds camera positions to keep free; `views` the diary cameras (wide, tall), then the others. */
export function plantWorld({ n, h, r, river, riverLines, trail, farmed, houses, mask, treeCount, subjects, clear, views }, { normal, patch, drape = cloudDrape(h, n) }) {
  const cell = (2 * HALF) / (n - 1), toGrid = (w) => (w + HALF) / cell, heightAt = reader(h, n)
  const signs = signposts(patch, subjects)
  const groundAt = (x, z) => patch.heightAt(x, z) ?? heightAt(x, z)
  const cellOf = (x, z) => Math.round(toGrid(z)) * n + Math.round(toGrid(x))
  return (postCount) => {
    const lanterns = Array.from({ length: postCount }, (_, i) => { const [x, z] = trailPoint(lanternShare(i, postCount)); return [x, heightAt(x, z), z] })
    // The trail lies far from every house, so the two kinds of light never meet.
    const lit = new Uint8Array(n * n)
    for (const [x, , z] of lanterns) lanternLight(lit, n, x, z)
    for (let k = 0; k < n * n; k++) if (lit[k]) mask[k * 4 + 3] = Math.min(255, mask[k * 4 + 3] + lit[k])

    const land = {
      groundAt, up: (x, z) => normal[cellOf(x, z) * 4 + 1] / 127.5 - 1,
      river: (x, z) => river[cellOf(x, z)], trail: (x, z) => trail[cellOf(x, z)], farmed: (x, z) => farmed[cellOf(x, z)],
      lanterns, houses, clear, views, fields: patch
    }
    const sacred = sacredMountain(land)
    const woods = oldForest(land, sacred)
    const life = placeLife(land, sacred, woods)
    const keepOpen = [sacred.sugi, sacred.shrine, sacred.crag, ...woods.giants, ...woods.logs, ...life.animals.filter((a) => a.kind !== 'duck').map((a) => a.from)]

    const trees = [], hides = hider(land), blocked = blocker(views, keepOpen)
    const crowds = roomFor(clear)
    const pick = rng(4242)
    for (let tries = 0; trees.length < treeCount * 6 && tries < treeCount * 12; tries++) {
      const x = (r() * 2 - 1) * (HALF - 6), z = (r() * 2 - 1) * (HALF - 6)
      const k = cellOf(x, z)
      const up = normal[k * 4 + 1] / 127.5 - 1
      if (farmed[k] > 0.04 || river[k] < 2.7 || trail[k] < 1.3 || up < 0.66) continue
      const y = heightAt(x, z), peak = flat(x - MOUNTAIN[0], z - MOUNTAIN[1])
      // Old forest closes around the foot of the diary mountain.
      const belt = smooth(30, 38, peak) * (1 - smooth(44, 62, peak))
      const wood = fbm(x * 0.045 + 70, z * 0.045, 3) + 0.24 * belt
      if (y > 29 + wood * 8) continue
      let nearHouse = Infinity
      for (const o of houses) nearHouse = Math.min(nearHouse, flat(o[0] - x, o[2] - z))
      const shore = river[k] < 6.5 && y < 8
      if (wood < 0.36 + r() * 0.12 && !(nearHouse < 7 && pick() < 0.35) && !(shore && pick() < 0.12)) continue
      if (crowds(x, y, z)) continue
      if (nearHouse < 2) continue
      // The last scene looks low across the lake, so its near shore stays open.
      if (views[4] && Math.hypot(views[4][0] - x, views[4][2] - z) < 26 && z < views[4][2] + 4) continue
      if (blocked(x, y, z)) continue
      if (peak < 46 && hides(x, z, 0.4, 3.2)) continue
      const kind = species({ x, z, y, up, shore, nearHouse, open: normal[k * 4 + 3] / 255, chance: pick() })
      trees.push(x, y - 0.1, z, 0.7 + r() * (0.75 + 0.45 * belt), r(), kind)
    }
    // Shade and moss under the crowns.
    const shadeOf = (x, z, radius) => splat(n, x, z, radius, (k, d) => { const f = 1 - d / radius; mask[k * 4 + 1] = Math.min(255, mask[k * 4 + 1] + f * 190) })
    for (let i = 0; i < trees.length; i += 6) shadeOf(trees[i], trees[i + 2], 2.6)
    for (const [x, , z] of [...woods.giants, sacred.sugi]) shadeOf(x, z, 5.5)

    // Chosen last, in a place the trees and rocks left free.
    const ledge = wolfLedge(land, sacred, Array.from({ length: trees.length / 6 }, (_, i) => trees.slice(i * 6, i * 6 + 6)))
    sacred.ledge = ledge
    life.animals.push({ kind: 'wolf', from: ledge, to: ledge, scale: 1.05, period: 60, seed: 0.4 })

    return {
      n, h, normal, mask, patch, groundAt, heightAt, lanterns, houses, sacred, woods, life, signs, river, trail, farmed,
      trees: new Float32Array(trees), drape, riverLines, fbm
    }
  }
}

/** Tells whether a tree at x, z would crowd one of the cameras. They are kept by squares of 8, so each tree looks only at the ones nearby. */
function roomFor(cameras) {
  const near = Array.from({ length: 1600 }, () => []), square = (v) => Math.min(39, Math.max(0, Math.floor((v + HALF) / 8)))
  for (const c of cameras) for (let j = square(c[2] - c[3]); j <= square(c[2] + c[3]); j++) for (let i = square(c[0] - c[3]); i <= square(c[0] + c[3]); i++) near[j * 40 + i].push(c)
  return (x, y, z) => near[square(z) * 40 + square(x)].some((c) => y + 4 > c[1] - 9 && flat(c[0] - x, c[2] - z) < c[3])
}

/** Tells whether a tree at x, z would touch something worth seeing, or stand between it and a camera. */
function blocker(views, things) {
  const sights = things.flatMap((o) => views.map((eye) => ({ o, eye, dx: eye[0] - o[0], dz: eye[2] - o[2], l: flat(eye[0] - o[0], eye[2] - o[2]) }))).filter((s) => s.l <= 95)
  return (x, y, z) => things.some((o) => flat(o[0] - x, o[2] - z) < 2.4) || sights.some(({ o, eye, dx, dz, l }) => {
    const t = ((x - o[0]) * dx + (z - o[2]) * dz) / l
    return t >= 0 && t <= 14 && Math.abs((x - o[0]) * dz - (z - o[2]) * dx) / l < 1.1 && y + 3.2 > o[1] + (eye[1] - o[1]) * t / l
  })
}

/** Normals in rgb and openness to the sky in alpha. */
export function surface(h, n, half = HALF) {
  const cell = 2 * half / (n - 1)
  const normal = new Uint8Array(n * n * 4), R = Math.max(2, Math.round(2.4 / cell))
  const offsets = [R, -R, R * n, -R * n, R * 3, -R * 3, R * 3 * n, -R * 3 * n]
  const ring = [[R, 0], [-R, 0], [0, R], [0, -R], [R * 3, 0], [-R * 3, 0], [0, R * 3], [0, -R * 3]]
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      const l = h[j * n + Math.max(0, i - 1)], ri = h[j * n + Math.min(n - 1, i + 1)]
      const u = h[Math.max(0, j - 1) * n + i], d = h[Math.min(n - 1, j + 1) * n + i]
      const nx = l - ri, ny = 2 * cell, nz = u - d, q = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      normal[k * 4] = (nx * q * 0.5 + 0.5) * 255
      normal[k * 4 + 1] = (ny * q * 0.5 + 0.5) * 255
      normal[k * 4 + 2] = (nz * q * 0.5 + 0.5) * 255
      let around = 0
      if (i >= R * 3 && j >= R * 3 && i < n - R * 3 && j < n - R * 3) for (let o = 0; o < 8; o++) around += h[k + offsets[o]]
      else for (const [a, b] of ring) around += h[clamp(j + b, 0, n - 1) * n + clamp(i + a, 0, n - 1)]
      normal[k * 4 + 3] = clamp(0.85 - (around / 8 - h[k]) * 0.17, 0.25, 1) * 255
    }
  }
  return normal
}

// ---- terraces ----
const softRamp = (v) => (v > 0 ? v * v / (v + 7) : 0)
/** Broad shape of the natural ground, for blending the terraces into it. */
function blurred(h, n, cell) {
  const m = 65, low = new Float32Array(m * m), R = Math.round(4 / cell), pace = Math.max(1, Math.round(R / 4))
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    let s = 0, c = 0
    for (let b = -R; b <= R; b += pace) for (let a = -R; a <= R; a += pace) { s += h[clamp(Math.round(j / (m - 1) * (n - 1)) + b, 0, n - 1) * n + clamp(Math.round(i / (m - 1) * (n - 1)) + a, 0, n - 1)]; c++ }
    low[j * m + i] = s / c
  }
  return low
}
function broad(low) {
  const m = 65
  return (x, z) => {
    const gx = clamp((x + HALF) / (2 * HALF) * (m - 1), 0, m - 1.001), gz = clamp((z + HALF) / (2 * HALF) * (m - 1), 0, m - 1.001)
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, e = (t) => t * t * (3 - 2 * t), k = j * m + i
    return mix(mix(low[k], low[k + 1], e(u)), mix(low[k + m], low[k + m + 1], e(u)), e(v))
  }
}
/** A slope facing the viewer, with spurs and hollows. */
const hill = (x, z) => 3.2 + 0.125 * softRamp(Math.min(54, x - 14)) + 0.165 * softRamp(Math.min(78, 47 - z)) + 3 * (noise(x * 0.047 + 3, z * 0.047 + 9) - 0.5)
/** 1 on the uphill side of the fields, 0 on the side toward the viewer. */
const upper = (x, z) => 1 - smooth(-2, 32, z - 0.3 * (x - FIELD[0]))
/** The hillside before it is cut into steps, in units of one step. It settles into the natural ground at the rim. */
function hillside(x, z, natural) {
  const rim = smooth(18, 42, flat((x - FIELD[0]) * 0.92, z - FIELD[1])) * (1 - upper(x, z))
  return ((rim > 0 ? mix(hill(x, z), natural(x, z) + 0.6, rim) : hill(x, z)) + 1.3 * (1 - 0.75 * rim) * (noise(x * 0.12 + 40, z * 0.12 + 30) - 0.5)) / STEP
}

/** Long, curved plots along the contours, as in Yamakoshi: a grass bank, an earth ridge, then a flat field or pond. */
function terraceRules(natural, plots) {
  const steps = new Map()
  const plot = (level, x, z) => {
    // Position along the contour decides where one plot ends and the next begins.
    let step = steps.get(level)
    if (!step) { const s = rng(level * 7349 + 11); step = { size: 11 + s() * 10, shift: s() * 40 }; steps.set(level, step) }
    const { size, shift } = step
    const t = (x * 0.53 + z * 0.848 + 3 * (noise(x * 0.1 + 9, z * 0.1) - 0.5) + shift) / size, id = Math.floor(t)
    const key = level * 1000 + id
    let p = plots.get(key)
    if (!p) {
      const q = rng(key * 31 + 5), roll = q()
      p = { kind: roll < 0.46 ? RICE : roll < 0.76 ? PADDY : POND, shade: 0.84 + q() * 0.32, seed: q(), x: 0, z: 0, count: 0, subject: 0 }
      plots.set(key, p)
    }
    return [p, Math.min(t - id, 1 - t + id) * size]
  }
  function at(x, z) {
    const a = (x - FIELD[0]) * 0.92, b = z - FIELD[1], far = a * a + b * b
    if (far > 42.1 * 42.1) return null
    const wob = 5 * (noise(x * 0.09, z * 0.09) - 0.5)
    let w = 1 - smooth(33, 39.5, flat(a, b) + wob)
    if (w <= 0) return null
    for (const [a, b] of FIELD_HOUSES) w *= smooth(1.4, 3.2, Math.hypot(x - a, z - b))
    const s = hillside(x, z, natural), e = 0.3, level = Math.floor(s), f = s - level
    const steep = Math.max(0.12, flat(hillside(x + e, z, natural) - s, hillside(x, z + e, natural) - s) / e)
    const [p, end] = plot(level, x, z)
    const outer = f / steep, inner = (1 - f) / steep, bank = Math.min(0.85, 0.42 / steep)
    const ridge = Math.min(outer - bank - 0.42, end - 0.24)
    // Distance to the nearest edge of the flat part; negative on ridges and banks.
    const edge = Math.min(ridge, inner - 0.08)
    const rim = 0.17 * (1 - smooth(-0.22, 0.2, ridge)) * smooth(0, bank, outer)
    const y = (level - 1 + smooth(0, bank, outer)) * STEP + rim - (p.kind === RICE ? 0 : 0.09) * smooth(0, 0.2, edge)
    return { y, keep: w, edge, outer: Math.max(0, outer - bank), bank: 1 - smooth(bank * 0.8, bank * 1.1, outer), plot: p }
  }
  return { at, plots }
}
/** Lays out the plots, and gives each one to a subject. */
function terraces(subjects, natural) {
  const rules = terraceRules(natural, new Map()), { at, plots } = rules
  // A plot takes the subject nearest to its middle; the plot under a label always takes that subject.
  for (let z = FIELD[1] - 45; z < FIELD[1] + 45; z += 0.5) for (let x = FIELD[0] - 46; x < FIELD[0] + 46; x += 0.5) {
    const f = at(x, z)
    if (f && f.edge > 0) { f.plot.x += x; f.plot.z += z; f.plot.count++ }
  }
  for (const p of plots.values()) {
    let best = 1e9
    subjects.forEach((u, i) => {
      const d = Math.hypot(p.x / p.count - u.at[0], p.z / p.count - u.at[1])
      if (d < best) { best = d; p.subject = i }
    })
  }
  subjects.forEach((u, i) => { const f = at(...u.at); if (f) { f.plot.subject = i; if (f.plot.kind === POND) f.plot.kind = PADDY } })
  return rules
}

/** Value between four neighbours of a grid. */
const between = (data, k, right, down, u, v) => (data[k] * (1 - u) + data[k + right] * u) * (1 - v) + (data[k + down] * (1 - u) + data[k + down + right] * u) * v

/** What `terraceRows` needs to make rows `from` to `to` of the fine ground: the part of the wide land under it, and the plots. */
export function patchJob({ n, h, mask, farmed, low, plots, patchSize: m, subjects }, from = 0, to = m) {
  const { at: [, cz], half } = TERRACE, coarse = 2 * HALF / (n - 1), first = Math.floor((cz - half + HALF) / coarse), end = Math.ceil((cz + half + HALF) / coarse) + 2
  const rows = (data, stride = 1) => data.slice(first * n * stride, end * n * stride)
  return { m, n, from, to, first, h: rows(h), mask: rows(mask, 4), farmed: rows(farmed), low, plots, subjects }
}

/** Rows of the fine ground for the terraces: heights, and for each point its plot, color, and distance to the edge. */
export function terraceRows({ m, n, from, to, first, h, mask, farmed, low, plots, subjects }) {
  const { at: [cx, cz], half } = TERRACE, cell = 2 * half / (m - 1), coarse = 2 * HALF / (n - 1), size = m * (to - from), fields = terraceRules(broad(low), plots)
  const height = new Float32Array(size), paint = new Uint8Array(size * 4), plot = new Uint8Array(size * 4), cover = new Uint8Array(size * 4)
  const subject = new Int8Array(size).fill(-1)
  for (let j = from; j < to; j++) for (let i = 0; i < m; i++) {
    const x = cx - half + i * cell, z = cz - half + j * cell, k = (j - from) * m + i
    const gx = (x + HALF) / coarse, gz = (z + HALF) / coarse, a = gx | 0, b = gz | 0, u = gx - a, v = gz - b, g = (b - first) * n + a
    height[k] = between(h, g, 1, n, u, v)
    for (let c = 0; c < 4; c++) cover[k * 4 + c] = between(mask, g * 4 + c, 4, n * 4, u, v)
    const keep = between(farmed, g, 1, n, u, v), f = keep > 0 && fields.at(x, z)
    if (!f) continue
    height[k] = mix(height[k], f.y, smooth(0.1, 0.9, keep))
    const inside = smooth(0.55, 0.9, keep)
    cover[k * 4 + 1] = smooth(-0.06, 0.2, f.edge) * inside * 255
    if (f.edge > 0.1 && inside > 0.5) subject[k] = f.plot.subject
    const color = subjects[f.plot.subject].color
    for (let c = 0; c < 3; c++) paint[k * 4 + c] = clamp(color[c] * f.plot.shade, 0, 255)
    paint[k * 4 + 3] = f.bank * keep * 255
    plot[k * 4] = f.plot.kind * 127
    plot[k * 4 + 1] = clamp(f.edge / 2) * 255
    plot[k * 4 + 2] = clamp(f.outer / 8) * 255
    plot[k * 4 + 3] = f.plot.seed * 255
  }
  return { m, from, h: height, mask: cover, paint, plot, subject }
}

/** Puts the rows together into the whole fine ground. */
export function joinPatch(parts) {
  const { m } = parts[0], { at: [cx, cz], half } = TERRACE, cell = 2 * half / (m - 1)
  const whole = (k, kind, stride) => { if (parts.length === 1) return parts[0][k]; const all = new kind(m * m * stride); for (const p of parts) all.set(p[k], p.from * m * stride); return all }
  const height = whole('h', Float32Array, 1)
  const heightAt = (x, z) => {
    const gx = (x - cx + half) / cell, gz = (z - cz + half) / cell
    if (gx < 1 || gz < 1 || gx > m - 2 || gz > m - 2) return null
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * m + i
    return height[k] * (1 - u) * (1 - v) + height[k + 1] * u * (1 - v) + height[k + m] * (1 - u) * v + height[k + m + 1] * u * v
  }
  return { n: m, h: height, normal: surface(height, m, half), mask: whole('mask', Uint8Array, 4), paint: whole('paint', Uint8Array, 4), plot: whole('plot', Uint8Array, 4), subject: whole('subject', Int8Array, 1), heightAt }
}

/** Where each subject's label stands: the point in its own fields nearest to the wished-for one. */
function signposts({ n, subject, plot }, subjects) {
  const { at: [cx, cz], half } = TERRACE, cell = 2 * half / (n - 1)
  return subjects.map(({ at, sign = at }, i) => {
    let best = 1e9, spot = at
    for (let k = 0; k < n * n; k++) {
      if (subject[k] !== i || plot[k * 4 + 1] < 45) continue
      const x = cx - half + k % n * cell, z = cz - half + Math.floor(k / n) * cell, d = Math.hypot(x - sign[0], z - sign[1])
      if (d < best) { best = d; spot = [x, z] }
    }
    return spot
  })
}

// ---- trees ----
export const SPECIES = ['conifer', 'cedar', 'broadleaf', 'persimmon', 'willow', 'pine', 'stewartia']
function species({ x, z, y, up, shore, nearHouse, open, chance }) {
  if (nearHouse < 8 && chance < 0.45) return 3
  if (shore && chance < 0.3) return 4
  if (y > 14 && (open > 0.87 || up < 0.75) && chance < 0.6) return 5
  // Cedar and evergreen oak share the forest in patches, with a few red-brown trunks of stewartia among them.
  if (chance > 0.93) return 6
  if (noise(x * 0.06 + 200, z * 0.06) > 0.5) return chance < 0.72 ? 1 : 0
  return chance < 0.72 ? 2 : 0
}

// ---- the mountain of the diary ----
/** Would something of a radius and height at x, z hide a lantern from the diary camera? */
function hider({ groundAt, lanterns, views }) {
  const sights = views.slice(0, 2).flatMap((eye) => lanterns.map(([x, y, z]) => ({ x, y, z, dx: eye[0] - x, dz: eye[2] - z, rise: eye[1] - y, l: flat(eye[0] - x, eye[2] - z) })))
  return (x, z, radius, tall) => {
    const y = groundAt(x, z)
    return sights.some((s) => {
      const t = ((x - s.x) * s.dx + (z - s.z) * s.dz) / s.l
      if (t < -radius || t > s.l) return false
      const side = Math.abs((x - s.x) * s.dz - (z - s.z) * s.dx) / s.l, sight = s.y + 0.6 + s.rise * Math.max(0, t) / s.l
      return side < radius + 0.35 && y + tall > sight - 0.5
    })
  }
}

/** Rocks, a great cedar, a small shrine, and the crag where the tengu stands. */
function sacredMountain({ groundAt, up, trail, lanterns, clear, views }) {
  const r = rng(1013)
  const hides = hider({ groundAt, lanterns, views })
  // The nearest free place to a wished-for one.
  const find = (wish, radius, tall, ok) => {
    for (let d = 0; d < 26; d += 0.5) for (let a = 0; a < 24; a++) {
      const x = wish[0] + Math.cos(a / 24 * 6.283) * d, z = wish[1] + Math.sin(a / 24 * 6.283) * d
      if (ok(x, z) && !hides(x, z, radius, tall)) return [x, groundAt(x, z), z]
    }
    return [wish[0], groundAt(...wish), wish[1]]
  }
  const sugi = find([-33, -17], 1.0, 7, (x, z) => up(x, z) > 0.8 && trail(x, z) > 1.9)
  const shrine = find([-41, -41.5], 0.9, 1.8, (x, z) => trail(x, z) > 1.2 && groundAt(x, z) > 34)
  const crag = find([-29.5, -38], 1.2, 4.6, (x, z) => trail(x, z) > 2 && groundAt(x, z) > 17)
  const rocks = []
  for (let tries = 0; rocks.length < 74 && tries < 5000; tries++) {
    const a = r() * 6.283, d = 5 + r() * 31, x = MOUNTAIN[0] + Math.cos(a) * d, z = MOUNTAIN[1] + Math.sin(a) * d
    const y = groundAt(x, z), s = 0.5 + Math.pow(r(), 2.4) * 1.5
    if (y < 11 || trail(x, z) < s + 0.7 || hides(x, z, s, s * 1.5)) continue
    if ([sugi, shrine, crag].some((o) => Math.hypot(o[0] - x, o[2] - z) < 2.2 + s)) continue
    if (clear.some((c) => Math.hypot(c[0] - x, c[2] - z) < 9 && y + 3 > c[1] - 6)) continue
    const low = Math.min(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([p, q]) => groundAt(x + p * s * 0.7, z + q * s * 0.7)))
    rocks.push([x, Math.min(y, low + s * 0.3) - s * 0.3, z, r() * 6.283, s * (0.8 + r() * 0.5), s * (0.8 + r() * 0.9), s * (0.8 + r() * 0.5), r()])
  }
  return { sugi, shrine, crag, rocks }
}

/** A few very old cedars near the cameras, with mossy boulders and fallen trunks around their roots. */
function oldForest({ groundAt, up, river, trail, farmed, houses, lanterns, clear, views }, { sugi, crag, shrine }) {
  const r = rng(660), hides = hider({ groundAt, lanterns, views }), giants = [], boulders = [], logs = []
  const dry = (x, z, gap) => river(x, z) > 2.6 + gap && trail(x, z) > 1 + gap && farmed(x, z) < 0.04 && !houses.some((o) => Math.hypot(o[0] - x, o[2] - z) < 2.4 + gap)
    && [sugi, crag, shrine].every((o) => Math.hypot(o[0] - x, o[2] - z) > 1.6 + gap)
  const open = (x, z, tall) => !hides(x, z, 1.5, tall) && !clear.some((c) => Math.hypot(c[0] - x, c[2] - z) < 12.5 && groundAt(x, z) + tall > c[1] - 7)
  for (const [wx, wz] of [[-61, -17], [-55, -14], [-28, -15], [-21, -21], [-68, -22], [-14, -30], [-42, 82], [-38, 90], [9, 88], [15, 91], [5, 42], [-33, 44], [90, 38], [-2, 28]]) {
    for (let tries = 0; tries < 90; tries++) {
      const a = r() * 6.283, d = tries * 0.07, x = wx + Math.cos(a) * d, z = wz + Math.sin(a) * d, size = 0.8 + r() * 0.4
      if (!dry(x, z, 0.6) || up(x, z) < 0.8 || !open(x, z, 6.6 * size) || giants.some((o) => Math.hypot(o[0] - x, o[2] - z) < 4)) continue
      giants.push([x, groundAt(x, z) - 0.1, z, r() * 6.283, size, size, size, r()])
      break
    }
  }
  // Loose boulders on the forest floor below the diary mountain.
  for (let tries = 0; boulders.length < 80 && tries < 900; tries++) {
    const a = 0.1 + r() * 2.9, d = 32 + r() * 18, x = MOUNTAIN[0] + Math.cos(a) * d, z = MOUNTAIN[1] + Math.sin(a) * d, s = 0.3 + r() * r() * 0.9
    if (dry(x, z, s * 0.5) && !hides(x, z, s, s * 1.4)) boulders.push([x, groundAt(x, z) - s * 0.25, z, r() * 6.283, s * (0.9 + r() * 0.5), s * (0.6 + r() * 0.4), s * (0.9 + r() * 0.5), r()])
  }
  for (const [gx, , gz] of giants) {
    for (let k = 0; k < 6; k++) {
      const a = r() * 6.283, d = 1.9 + r() * 3, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, s = 0.3 + r() * r() * 0.9
      if (dry(x, z, s * 0.5) && !hides(x, z, s, s * 1.4)) boulders.push([x, groundAt(x, z) - s * 0.25, z, r() * 6.283, s * (0.9 + r() * 0.5), s * (0.6 + r() * 0.4), s * (0.9 + r() * 0.5), r()])
    }
    for (let tries = 0; tries < 12; tries++) {
      // A trunk lies along the contour, so both of its ends touch the ground.
      const a = r() * 6.283, x = gx + Math.cos(a) * 3.2, z = gz + Math.sin(a) * 3.2, turn = r() * 6.283, [cx, cz] = [Math.cos(turn) * 1.7, -Math.sin(turn) * 1.7]
      const ends = [groundAt(x + cx, z + cz), groundAt(x - cx, z - cz)], y = groundAt(x, z)
      if (Math.max(...ends, y) - Math.min(...ends, y) > 0.4 || !dry(x, z, 1.4) || giants.some((o) => Math.hypot(o[0] - x, o[2] - z) < 2.4) || hides(x, z, 1.6, 0.7)) continue
      logs.push([x, Math.min(...ends, y), z, turn, 1, 0.8 + r() * 0.5, 1, r()])
      break
    }
  }
  return { giants, boulders, logs }
}

/** A ledge for the wolf on the right-hand ridge, with only sky behind it in the diary scene and in the night scene. */
function wolfLedge(land, { sugi, crag, shrine, rocks }, trees) {
  const { groundAt, trail, views } = land, hides = hider(land), wish = [-26, -48], eyes = [views[0], views[4]].filter(Boolean)
  const onSkyline = (eye, x, y, z) => {
    for (let f = 0.3; f < 2.4; f += 0.012) {
      if (Math.abs(f - 1) < 0.02) continue
      const X = mix(eye[0], x, f), Z = mix(eye[2], z, f)
      if (Math.max(Math.abs(X), Math.abs(Z)) > HALF - 2) break
      if (groundAt(X, Z) > mix(eye[1], y, f)) return false
    }
    return true
  }
  // A tree in front of the wolf or close behind it would blur its outline.
  const overlaps = (eye, x, z, t) => {
    const dx = eye[0] - x, dz = eye[2] - z, l = Math.hypot(dx, dz), along = ((t[0] - x) * dx + (t[2] - z) * dz) / l
    return along > -14 && along < 14 && Math.abs((t[0] - x) * dz - (t[2] - z) * dx) / l < 1.4
  }
  const ok = (x, z) => trail(x, z) > 2.5 && groundAt(x, z) > 14 && !hides(x, z, 0.9, 1.4)
    && [sugi, crag, shrine].every((o) => Math.hypot(o[0] - x, o[2] - z) > 7) && rocks.every((o) => Math.hypot(o[0] - x, o[2] - z) > 1.2 + o[4])
    && eyes.every((eye) => onSkyline(eye, x, groundAt(x, z) + 0.65, z))
    && !trees.some((t) => Math.hypot(t[0] - x, t[2] - z) < 2 || eyes.some((eye) => overlaps(eye, x, z, t)))
  for (let d = 0; d < 14; d += 0.4) for (let a = 0; a < 24; a++) {
    const x = wish[0] + Math.cos(a / 24 * 6.283) * d, z = wish[1] + Math.sin(a / 24 * 6.283) * d
    if (ok(x, z)) return [x, groundAt(x, z) + 0.3, z]
  }
  return [wish[0], groundAt(...wish) + 0.3, wish[1]]
}

// ---- animals and the boat ----
function placeLife({ groundAt, up, river, trail, farmed, houses, clear, fields }, sacred, woods) {
  const n = fields.n, { at: [cx, cz], half } = TERRACE, cell = 2 * half / (n - 1)
  const free = (x, z) => river(x, z) > 2.7 && up(x, z) > 0.86 && farmed(x, z) < 0.05
    && !houses.some((o) => Math.hypot(o[0] - x, o[2] - z) < 2.2) && !clear.some((c) => Math.hypot(c[0] - x, c[2] - z) < 5)
    && [sacred.sugi, ...woods.giants, ...woods.logs].every((o) => Math.hypot(o[0] - x, o[2] - z) > 2.2)
  const near = (wish, ok) => {
    for (let d = 0; d < 14; d += 0.2) for (let a = 0; a < 20; a++) {
      const x = wish[0] + Math.cos(a / 20 * 6.283) * d, z = wish[1] + Math.sin(a / 20 * 6.283) * d
      if (ok(x, z)) return [x, groundAt(x, z), z]
    }
    return [wish[0], groundAt(...wish), wish[1]]
  }
  // Herons stand on the earth ridge right beside water.
  const texel = (x, z) => Math.round((z - cz + half) / cell) * n + Math.round((x - cx + half) / cell)
  const ridge = (x, z) => {
    const k = texel(x, z)
    if (fields.mask[k * 4 + 1] > 20 || fields.paint[k * 4 + 3] > 60) return false
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const q = texel(x + a * 0.5, z + b * 0.5); return fields.mask[q * 4 + 1] > 200 && fields.plot[q * 4] > 60 })
  }
  // The fox and tanuki keep to level earth beside the plots.
  const verge = (x, z) => {
    const k = texel(x, z)
    return fields.mask[k * 4 + 1] < 10 && fields.normal[k * 4 + 1] > 236 && !houses.some((o) => Math.hypot(o[0] - x, o[2] - z) < 2)
  }
  const animals = []
  const add = (kind, wish, ok, scale, reach, period) => {
    const from = near(wish, ok), s = rng(animals.length * 97 + 3)
    let to = from
    for (let i = 0; i < 40 && reach; i++) {
      const a = s() * 6.283, x = from[0] + Math.cos(a) * reach, z = from[2] + Math.sin(a) * reach
      if (ok(x, z) && ok((x + from[0]) / 2, (z + from[2]) / 2)) { to = [x, groundAt(x, z), z]; break }
    }
    animals.push({ kind, from, to, scale, period, seed: s() })
  }
  for (const wish of [[64, 26], [47, 17], [66, 6]]) add('heron', wish, ridge, 0.78, 0, 34)
  add('fox', [66, 30], verge, 0.85, 1.2, 26)
  add('tanuki', [44, 32], verge, 0.8, 0.8, 31)
  add('tanuki', [10, 86], free, 0.85, 1.2, 37)
  add('deer', [1, 98], free, 1, 1.6, 33)
  add('deer', [3.4, 99.5], free, 0.88, 1.2, 41)
  add('deer', [9, 60], free, 0.92, 1.4, 38)
  const path = (x, z) => trail(x, z) < 1.6 && up(x, z) > 0.7
  add('rabbit', [-36, -10], path, 0.8, 0.9, 19)
  add('rabbit', [-41, -9], path, 0.7, 0.8, 23)
  const lake = (x, z) => river(x, z) < -2.5
  for (const wish of [[-3, 79], [-4.3, 80], [-2.2, 80.4]]) add('duck', wish, lake, 0.55, 2.2, 52)
  return { animals, boat: near([-9, 71], (x, z) => river(x, z) < -5) }
}

/** Broad ground height, and how the wind meets it, so the sea of clouds piles up and thins around the hills. */
export function cloudDrape(h, n) {
  const m = 128, step = 2 * HALF / m, tall = new Float32Array(m * m), out = new Uint8Array(m * m * 4)
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    let s = 0
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) s += h[Math.min(n - 1, Math.round((j + b / 3) / m * n)) * n + Math.min(n - 1, Math.round((i + a / 3) / m * n))]
    tall[j * m + i] = s / 9
  }
  const at = (x, z) => tall[clamp(Math.round(z), 0, m - 1) * m + clamp(Math.round(x), 0, m - 1)]
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ahead = (d, s = 0) => at(i + (WIND[0] * d - WIND[1] * s) / step, j + (WIND[1] * d + WIND[0] * s) / step)
    const k = (j * m + i) * 4
    out[k] = clamp(tall[j * m + i] / 64) * 255
    out[k + 1] = clamp((ahead(5) + ahead(9)) / 128) * 255
    out[k + 2] = clamp((ahead(-6) + ahead(-11)) / 128) * 255
    out[k + 3] = clamp(0.5 + (ahead(3, 7) - ahead(3, -7)) / 50) * 255
  }
  return { n: m, data: out }
}

/** Tileable 3D noise for the clouds. */
export function buildCloudNoise(s = 48) {
  const r = rng(99)
  const out = new Uint8Array(s * s * s)
  const layers = [[4, 0.5], [8, 0.28], [16, 0.15], [24, 0.07]].map(([f, a]) => {
    const v = new Float32Array(f * f * f)
    for (let i = 0; i < v.length; i++) v[i] = r()
    return [f, a, v]
  })
  const sum = new Float64Array(s * s * s)
  for (const [f, a, v] of layers) {
    // The same steps along each axis: the two neighbours and the weight between them.
    const low = [], high = [], part = []
    for (let i = 0; i < s; i++) { const t = (i / s) * f, k = t | 0, u = t - k; low.push(k); high.push((k + 1) % f); part.push(u * u * (3 - 2 * u)) }
    for (let z = 0, k = 0; z < s; z++) for (let y = 0; y < s; y++) {
      const p = (low[z] * f + low[y]) * f, q = (low[z] * f + high[y]) * f, P = (high[z] * f + low[y]) * f, Q = (high[z] * f + high[y]) * f, w = part[y], d = part[z]
      for (let x = 0; x < s; x++, k++) {
        const i = low[x], j = high[x], u = part[x]
        sum[k] += a * mix(mix(mix(v[p + i], v[p + j], u), mix(v[q + i], v[q + j], u), w), mix(mix(v[P + i], v[P + j], u), mix(v[Q + i], v[Q + j], u), w), d)
      }
    }
  }
  for (let k = 0; k < sum.length; k++) out[k] = clamp(sum[k]) * 255
  return { s, data: out }
}
