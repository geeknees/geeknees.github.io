// ABOUTME: Generates the landscape data: heights, normals, masks, and object placement.
// ABOUTME: Everything is deterministic, so the scene looks the same on every visit.

export const HALF = 160
export const MOUNTAIN = [-45, -50]
export const FIELD = [48, 8]
export const LAKE = [-12, 70]
const LAKE_LEVEL = 1.5

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lattice = new Float32Array(65536)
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

/** Points along a polyline, evenly spaced by length. */
function evenly(line, count) {
  const len = [0]
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const total = len[len.length - 1], out = []
  for (let i = 0, k = 1; i < count; i++) {
    const d = total * (0.015 + 0.97 * (count > 1 ? i / (count - 1) : 1))
    while (k < len.length - 1 && len[k] < d) k++
    const f = (d - len[k - 1]) / (len[k] - len[k - 1])
    out.push([mix(line[k - 1][0], line[k][0], f), mix(line[k - 1][1], line[k][1], f)])
  }
  return out
}

const RIVERS = [
  [[-158, 22], [-118, 40], [-86, 34], [-58, 52], [-34, 60], LAKE],
  [[24, -158], [30, -110], [8, -72], [14, -34], [2, 2], [10, 34], [-4, 54], LAKE],
  [[158, 66], [118, 82], [84, 66], [50, 76], [22, 66], LAKE]
]

function erode(h, n, drops, r) {
  for (let d = 0; d < drops; d++) {
    let x = r() * (n - 3) + 1, y = r() * (n - 3) + 1, dx = 0, dy = 0, speed = 1, water = 1, sediment = 0
    for (let s = 0; s < 42; s++) {
      const xi = x | 0, yi = y | 0, u = x - xi, v = y - yi, i = yi * n + xi
      const a = h[i], b = h[i + 1], c = h[i + n], e = h[i + n + 1]
      const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u
      const here = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v
      dx = dx * 0.1 - gx * 0.9
      dy = dy * 0.1 - gy * 0.9
      const l = Math.hypot(dx, dy)
      if (l < 1e-6) break
      dx /= l; dy /= l
      x += dx; y += dy
      if (x < 1 || y < 1 || x >= n - 2 || y >= n - 2) break
      const xj = x | 0, yj = y | 0, p = x - xj, q = y - yj, j = yj * n + xj
      const next = h[j] * (1 - p) * (1 - q) + h[j + 1] * p * (1 - q) + h[j + n] * (1 - p) * q + h[j + n + 1] * p * q
      const diff = next - here
      const cap = Math.max(-diff, 0.012) * speed * water * 5
      let change
      if (sediment > cap || diff > 0) {
        change = diff > 0 ? Math.min(diff, sediment) : (sediment - cap) * 0.25
        sediment -= change
      } else {
        change = -Math.min((cap - sediment) * 0.28, -diff)
        sediment -= change
      }
      h[i] += change * (1 - u) * (1 - v)
      h[i + 1] += change * u * (1 - v)
      h[i + n] += change * (1 - u) * v
      h[i + n + 1] += change * u * v
      speed = Math.sqrt(Math.max(0, speed * speed - diff * 3))
      water *= 0.985
    }
  }
}

export function buildWorld({ size: n, trees: treeCount, posts: postCount, subjects, clear = [] }) {
  const r = rng(7)
  const cell = (2 * HALF) / (n - 1)
  const toGrid = (w) => (w + HALF) / cell
  const h = new Float32Array(n * n)
  const river = new Float32Array(n * n).fill(99)
  const level = new Float32Array(n * n)
  const trail = new Float32Array(n * n).fill(99)

  function splat(target, x, z, radius, write) {
    const gx = toGrid(x), gz = toGrid(z), gr = radius / cell
    for (let j = Math.max(0, Math.ceil(gz - gr)); j <= Math.min(n - 1, gz + gr); j++) {
      for (let i = Math.max(0, Math.ceil(gx - gr)); i <= Math.min(n - 1, gx + gr); i++) {
        const d = Math.hypot(i - gx, j - gz) * cell
        const k = j * n + i
        if (write) write(k, d)
        else if (d < target[k]) target[k] = d
      }
    }
  }

  const riverLines = RIVERS.map((points) => spline(points, 260))
  for (const line of riverLines) {
    let along = 0
    for (let i = line.length - 1; i >= 0; i--) {
      if (i < line.length - 1) along += Math.hypot(line[i][0] - line[i + 1][0], line[i][1] - line[i + 1][1])
      const y = LAKE_LEVEL + Math.max(0, along - 20) * 0.03
      const wide = 0.5 * Math.sin(along * 0.13)
      splat(river, line[i][0], line[i][1], 17, (k, d) => {
        d -= wide
        if (d < river[k]) { river[k] = d; level[k] = y }
      })
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i * cell - HALF, z = j * cell - HALF, k = j * n + i
      const a = Math.atan2(z - LAKE[1], x - LAKE[0])
      const shore = 17 + 3.5 * Math.sin(a * 2 + 1) + 2 * Math.sin(a * 5 + 2) + 4 * (noise(x * 0.12, z * 0.12) - 0.5)
      const d = Math.hypot(x - LAKE[0], z - LAKE[1]) - shore + 1.5
      if (d < river[k]) { river[k] = d; level[k] = LAKE_LEVEL }
    }
  }

  // Large shapes: a ring of ridges, one tall mountain, and a low basin for the fields and the lake.
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i * cell - HALF, z = j * cell - HALF
      const wx = x + 16 * (fbm(x * 0.021 + 4, z * 0.021, 3) - 0.44), wz = z + 16 * (fbm(x * 0.021, z * 0.021 + 40, 3) - 0.44)
      const rg = ridged(wx * 0.0175 + 3.1, wz * 0.0175 + 8.2, 6)
      const basin = Math.max(
        1 - smooth(26, 62, Math.hypot(x - FIELD[0], z - FIELD[1])),
        1 - smooth(18, 58, Math.hypot(x - LAKE[0], z - LAKE[1])),
        1 - smooth(14, 52, Math.hypot(x - 16, z - 104)),
        1 - smooth(14, 50, Math.hypot(x + 24, z - 22)),
        0.8 * (1 - smooth(10, 46, Math.hypot(x + 84, z - 40)))
      )
      const amp = mix(33, 15, smooth(0, 100, z))
      const dm = Math.hypot(wx - MOUNTAIN[0], wz - MOUNTAIN[1])
      const cone = 43 * Math.exp(-Math.pow(dm / 27, 1.3))
      h[j * n + i] = 3 + fbm(x * 0.05, z * 0.05, 4) * 5 + Math.pow(rg, 1.25) * amp * (1 - basin) * smooth(20, 66, dm) + cone * (0.8 + rg * 0.34)
    }
  }
  erode(h, n, Math.round(n * n * 0.16), r)

  // Terraced fields: every cell is flat, at a height quantized from a gentle slope.
  const field = new Float32Array(n * n)
  const farmed = new Float32Array(n * n)
  const paint = new Uint8Array(n * n * 4)
  const SPACING = 5.6
  const cells = new Map()
  const cellAt = (cx, cz) => {
    const key = cx * 1000 + cz
    let c = cells.get(key)
    if (!c) {
      const s = rng(cx * 7349 + cz * 9151)
      const x = (cx + 0.5 + (s() - 0.5) * 0.75) * SPACING, z = (cz + 0.5 + (s() - 0.5) * 0.75) * SPACING
      let best = 0, bd = 1e9
      subjects.forEach((u, i) => {
        const d = Math.hypot(x - u.at[0], z - u.at[1])
        if (d < bd) { bd = d; best = i }
      })
      const slope = 3.6 + 0.2 * Math.max(0, x - FIELD[0] + 26) + 0.12 * Math.max(0, FIELD[1] + 20 - z)
      c = { x, z, y: Math.round(slope / 1.15) * 1.15, subject: best, shade: 0.8 + s() * 0.42, angle: s() }
      cells.set(key, c)
    }
    return c
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i * cell - HALF, z = j * cell - HALF, k = j * n + i
      const wob = 5 * (noise(x * 0.09, z * 0.09) - 0.5)
      const w = 1 - smooth(25, 33, Math.hypot((x - FIELD[0]) * 0.92, z - FIELD[1]) + wob)
      if (w <= 0) continue
      const wx = x + 2.4 * (noise(x * 0.16, z * 0.16) - 0.5), wz = z + 2.4 * (noise(x * 0.16 + 50, z * 0.16) - 0.5)
      const cx = Math.floor(wx / SPACING), cz = Math.floor(wz / SPACING)
      let d1 = 1e9, d2 = 1e9, c1
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const c = cellAt(cx + a, cz + b), d = Math.hypot(wx - c.x, wz - c.z)
        if (d < d1) { d2 = d1; d1 = d; c1 = c } else if (d < d2) d2 = d
      }
      const edge = smooth(0.25, 0.95, d2 - d1)
      const keep = w * smooth(3, 6, river[k])
      h[k] = mix(h[k], c1.y + 0.3 * (1 - edge), keep)
      field[k] = keep * edge
      farmed[k] = keep
      const col = subjects[c1.subject].color
      for (let q = 0; q < 3; q++) paint[k * 4 + q] = clamp(col[q] * c1.shade, 0, 255)
      paint[k * 4 + 3] = c1.angle * 255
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

  const heightAt = (x, z) => {
    const gx = clamp(toGrid(x), 0, n - 1.001), gz = clamp(toGrid(z), 0, n - 1.001)
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * n + i
    return h[k] * (1 - u) * (1 - v) + h[k + 1] * u * (1 - v) + h[k + n] * (1 - u) * v + h[k + n + 1] * u * v
  }

  // The diary trail zigzags up the south face, so every lantern faces the viewer.
  const trailLine = []
  for (let i = 0; i <= 500; i++) {
    const t = i / 500
    const a = Math.PI / 2 - 0.05 + 0.86 * (1 - 0.25 * t) * Math.sin(t * Math.PI * 6.5 + 0.4)
    const d = mix(41, 2.5, Math.pow(t, 0.92))
    trailLine.push([MOUNTAIN[0] + Math.cos(a) * d, MOUNTAIN[1] + Math.sin(a) * d])
  }
  for (const [x, z] of trailLine) splat(trail, x, z, 3)
  const lanterns = evenly(trailLine, postCount).map(([x, z]) => [x, heightAt(x, z), z])

  const houses = []
  const lakeSide = [[14, 78], [17, 81], [20, 77.5], [13, 83], [24, 81], [-36, 62], [-39, 65], [-41, 61], [-30, 88], [-26, 91], [-33, 91]]
  const fieldSide = [[24, 26], [27, 29], [31, 32], [35, 34.5], [22, 21], [40, 37], [20, 16]]
  for (const [x, z] of [...lakeSide, ...fieldSide]) {
    if (river[Math.round(toGrid(z)) * n + Math.round(toGrid(x))] < 2.6) continue
    const s = 0.8 + r() * 0.35
    houses.push([x, heightAt(x, z) - 0.15, z, r() * 3.14, 1.7 * s, 1.0 * s, 1.15 * s])
  }

  const glow = new Uint8Array(n * n)
  const light = (x, z, radius, power) => splat(null, x, z, radius, (k, d) => {
    const f = 1 - d / radius
    glow[k] = Math.min(255, glow[k] + f * f * 255 * power)
  })
  lanterns.forEach(([x, , z]) => light(x, z, 3.6, 0.8))
  houses.forEach(([x, , z]) => light(x, z, 4.2, 0.55))

  const normal = new Uint8Array(n * n * 4)
  const mask = new Uint8Array(n * n * 4)
  const R = Math.max(2, Math.round(2.4 / cell))
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      const l = h[j * n + Math.max(0, i - 1)], ri = h[j * n + Math.min(n - 1, i + 1)]
      const u = h[Math.max(0, j - 1) * n + i], d = h[Math.min(n - 1, j + 1) * n + i]
      let nx = l - ri, ny = 2 * cell, nz = u - d
      const q = 1 / Math.hypot(nx, ny, nz)
      normal[k * 4] = (nx * q * 0.5 + 0.5) * 255
      normal[k * 4 + 1] = (ny * q * 0.5 + 0.5) * 255
      normal[k * 4 + 2] = (nz * q * 0.5 + 0.5) * 255
      let around = 0
      for (const [a, b] of [[R, 0], [-R, 0], [0, R], [0, -R], [R * 3, 0], [-R * 3, 0], [0, R * 3], [0, -R * 3]]) {
        around += h[clamp(j + b, 0, n - 1) * n + clamp(i + a, 0, n - 1)]
      }
      normal[k * 4 + 3] = clamp(0.85 - (around / 8 - h[k]) * 0.17, 0.25, 1) * 255
      mask[k * 4] = (1 - smooth(0.35, 1.0, trail[k])) * 255
      mask[k * 4 + 1] = field[k] * 255
      mask[k * 4 + 2] = water[k] * 255
      mask[k * 4 + 3] = glow[k]
    }
  }

  const trees = []
  for (let tries = 0; trees.length < treeCount * 5 && tries < treeCount * 12; tries++) {
    const x = (r() * 2 - 1) * (HALF - 6), z = (r() * 2 - 1) * (HALF - 6)
    const k = Math.round(toGrid(z)) * n + Math.round(toGrid(x))
    const y = heightAt(x, z), up = normal[k * 4 + 1] / 127.5 - 1
    const wood = fbm(x * 0.045 + 70, z * 0.045, 3)
    if (farmed[k] > 0.12 || river[k] < 2.7 || trail[k] < 1.3 || up < 0.66 || y > 29 + wood * 8) continue
    if (wood < 0.36 + r() * 0.12) continue
    if (clear.some((c) => Math.hypot(c[0] - x, c[2] - z) < 13 && y + 4 > c[1] - 9)) continue
    if (houses.some((o) => Math.hypot(o[0] - x, o[2] - z) < 2)) continue
    trees.push(x, y - 0.1, z, 0.7 + r() * 0.75, r())
  }

  return { n, h, normal, mask, paint, heightAt, lanterns, houses, trees: new Float32Array(trees), riverLines, fbm }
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
  const e = (t) => t * t * (3 - 2 * t)
  for (let z = 0, k = 0; z < s; z++) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++, k++) {
    let sum = 0
    for (const [f, a, v] of layers) {
      const X = (x / s) * f, Y = (y / s) * f, Z = (z / s) * f
      const i = X | 0, j = Y | 0, l = Z | 0, u = e(X - i), w = e(Y - j), q = e(Z - l)
      const i1 = (i + 1) % f, j1 = (j + 1) % f, l1 = (l + 1) % f
      const g = (a1, b1, c1) => v[(c1 * f + b1) * f + a1]
      const p = (c1) => mix(mix(g(i, j, c1), g(i1, j, c1), u), mix(g(i, j1, c1), g(i1, j1, c1), u), w)
      sum += a * mix(p(l), p(l1), q)
    }
    out[k] = clamp(sum) * 255
  }
  return { s, data: out }
}
