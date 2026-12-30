// ABOUTME: Builds every mesh in the landscape from simple solids: trees, houses, animals, the boat, and the shrine.
// ABOUTME: A vertex is x, y, z, tag, normal. The tag picks a color; tags above 32 also name a moving part.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }
const TAU = Math.PI * 2

/** Colors by tag. The first four are the walls, roofs, stone, and lit windows of the houses. */
export const TAG = {
  wall: 0, roof: 1, stone: 2, lit: 3, mossy: 4, wood: 5, rope: 6, paper: 7, rock: 8, white: 9, black: 10,
  fox: 11, deer: 12, tanuki: 13, red: 14, robe: 15, rabbit: 16, green: 17, copper: 18, bark: 19, beak: 20, foliage: 21, wolf: 22, wolfDark: 23, wolfPale: 24,
  cap: 25, log: 26, dead: 27, dusk: 28
}
export const PALETTE = [
  [0.42, 0.38, 0.31], [0.085, 0.08, 0.085], [0.3, 0.28, 0.25], [0.5, 0.4, 0.25], [0.12, 0.115, 0.1], [0.17, 0.105, 0.06], [0.5, 0.39, 0.19], [0.78, 0.76, 0.7],
  [0.185, 0.17, 0.152], [0.74, 0.74, 0.72], [0.03, 0.03, 0.035], [0.44, 0.17, 0.045], [0.27, 0.145, 0.065], [0.15, 0.115, 0.08], [0.46, 0.06, 0.035], [0.52, 0.46, 0.33],
  [0.33, 0.25, 0.17], [0.03, 0.12, 0.07], [0.12, 0.2, 0.16], [0.15, 0.085, 0.052], [0.5, 0.34, 0.08], [0.035, 0.07, 0.03],
  [0.2, 0.165, 0.12], [0.085, 0.072, 0.058], [0.34, 0.29, 0.22], [0.2, 0.15, 0.115], [0.1, 0.065, 0.04], [0.32, 0.29, 0.25], [0.014, 0.03, 0.014]
]
export const HEAD = 32, LEG_A = 64, LEG_B = 96, WING = 128

function tri(o, a, b, c, tag, n) {
  const m = n || norm(cross(sub(b, a), sub(c, a)))
  for (const p of [a, b, c]) o.push(...p, tag, ...m)
}
const quad = (o, a, b, c, d, tag) => { tri(o, a, b, c, tag); tri(o, a, c, d, tag) }
/** A thin sheet. The shader turns its normal toward the viewer, so one side is enough. */
const sheet = quad
function box(o, x0, y0, z0, x1, y1, z1, tag) {
  quad(o, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tag); quad(o, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tag)
  quad(o, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tag); quad(o, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tag)
  quad(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], tag)
}
/** Smooth ellipsoid. */
function ball(o, c, r, tag, seg = 7, rows = 5) {
  const at = (i, j) => { const a = i / seg * TAU, b = j / rows * Math.PI; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)] }
  const put = (d) => o.push(c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2], tag, ...norm([d[0] / r[0], d[1] / r[1], d[2] / r[2]]))
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = at(i, j), b = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1)
    if (j) [a, b, e].forEach(put)
    if (j < rows - 1) [a, e, d].forEach(put)
  }
}
/** Tapered limb between two points. */
function limb(o, a, b, ra, rb, tag, seg = 5) {
  const z = norm(sub(b, a)), x = norm(cross(Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], z)), y = cross(z, x)
  const dir = (i) => { const t = i / seg * TAU; return x.map((v, k) => v * Math.cos(t) + y[k] * Math.sin(t)) }
  const put = (p, d, r) => o.push(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r, tag, ...d)
  for (let i = 0; i < seg; i++) {
    const d = dir(i), e = dir(i + 1)
    put(a, d, ra); put(a, e, ra); put(b, e, rb); put(a, d, ra); put(b, e, rb); put(b, d, rb)
  }
}
/** Rounded clump of leaves with an uneven outline. */
const GOLD = (1 + Math.sqrt(5)) / 2
const ICO = [[-1, GOLD, 0], [1, GOLD, 0], [-1, -GOLD, 0], [1, -GOLD, 0], [0, -1, GOLD], [0, 1, GOLD], [0, -1, -GOLD], [0, 1, -GOLD], [GOLD, 0, -1], [GOLD, 0, 1], [-GOLD, 0, -1], [-GOLD, 0, 1]].map(norm)
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
const rough = (d, s) => 1 + 0.16 * Math.sin(d[0] * 5.1 + s * 3) * Math.cos(d[2] * 4.3 + s) + 0.08 * Math.sin(d[1] * 7 + s * 2)
function clump(o, c, r, seed, tag = 0, center = [0, 1, 0]) {
  for (const f of FACES) for (const i of f) {
    const d = ICO[i], k = rough(d, seed), p = [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k]
    // Normals lean away from the middle of the whole crown, so the clumps shade as one tree.
    o.push(...p, tag, ...norm([d[0] + (p[0] - center[0]) * 0.6, d[1] + (p[1] - center[1]) * 0.6, d[2] + (p[2] - center[2]) * 0.6]))
  }
}

/** A closed or open surface over a grid of points, with smooth normals. `at(j, i)` gives a point; i wraps around. */
function skin(o, at, rows, seg, tag) {
  const P = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: seg }, (_, i) => at(j, i)))
  // Where a ring closes to a point there is no slope to measure, so the normal points straight out of the end.
  const end = (j) => norm(sub(P[j][0], P[j ? j - 1 : 1].reduce((s, p) => s.map((v, k) => v + p[k] / seg), [0, 0, 0])))
  const N = P.map((row, j) => row.map((_, i) => Math.hypot(...sub(row[0], row[seg >> 1])) < 1e-3 ? end(j) : norm(cross(sub(P[Math.min(rows, j + 1)][i], P[Math.max(0, j - 1)][i]), sub(P[j][(i + 1) % seg], P[j][(i + seg - 1) % seg])))))
  const put = (j, i) => o.push(...P[j][i % seg], tag, ...N[j][i % seg])
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) for (const [a, b] of [[j, i], [j, i + 1], [j + 1, i], [j + 1, i], [j, i + 1], [j + 1, i + 1]]) put(a, b)
}
/** Rounded boulder with an uneven surface. */
function boulder(o, c, r, seed, tag, seg = 9, rows = 6) {
  skin(o, (j, i) => {
    const a = i / seg * TAU, b = (1 - j / rows) * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    const k = 1 + 0.17 * Math.sin(d[0] * 3.1 + seed * 5) * Math.cos(d[2] * 2.7 + seed) + 0.1 * Math.sin(d[1] * 5 + d[0] * 4 + seed * 2)
    return d.map((v, q) => c[q] + v * r[q] * k)
  }, rows, seg, tag)
}

/** Sprays of leaves over a crown: each is a small triangle, dark at its root, so the outline is feathery and the inside is deep. */
function sprays(o, c, r, count, size, seed, { droop = 0.25, center = [0, 1, 0], tag = 0, under = -0.45 } = {}) {
  for (let k = 0; k < count; k++) {
    const y = 1 - (1 - under) * (k + 0.5) / count, a = k * 2.39996 + seed, w = Math.sqrt(1 - y * y), d = [w * Math.cos(a), y, w * Math.sin(a)]
    const m = rough(d, seed) * (0.86 + 0.2 * Math.abs(Math.sin(k * 12.9 + seed))), p = d.map((v, i) => c[i] + v * r[i] * m * 0.8)
    const s = size * (0.75 + 0.5 * Math.abs(Math.sin(k * 7.7 + seed * 3))), t = norm([-Math.sin(a), 0.3 * Math.sin(k * 3.3), Math.cos(a)])
    const out = norm([d[0] * r[0], d[1] * r[1] * 0.7 - droop * size, d[2] * r[2]])
    const n = norm([d[0] + (p[0] - center[0]) * 0.6, d[1] + 0.35 + (p[1] - center[1]) * 0.4, d[2] + (p[2] - center[2]) * 0.6])
    const root = tag || 0.42
    o.push(...p.map((v, i) => v + t[i] * s * 0.62), root, ...n, ...p.map((v, i) => v + out[i] * s * 1.25), tag, ...n, ...p.map((v, i) => v - t[i] * s * 0.62), root, ...n)
  }
}
/** The dark inside of a crown. */
const heart = (o, c, r, seed, tag = 0.3) => clump(o, c, r.map((v) => v * 0.8), seed, tag, c)

/** One ragged, drooping tier of a conifer. */
function tier(o, c, r, rise, seg, seed, tag = 0) {
  const p = (i) => { const q = i % seg, a = (q + seed * 0.37) / seg * TAU, w = r * (q % 2 ? 0.62 : 1.05) * (0.82 + 0.3 * Math.abs(Math.sin(q * 2.3 + seed * 1.7))); return [c[0] + Math.cos(a) * w, c[1] - (q % 2 ? 0 : r * 0.24), c[2] + Math.sin(a) * w] }
  const top = [c[0] * 0.6, c[1] + rise, c[2] * 0.6]
  for (let i = 0; i < seg; i++) for (const q of [top, p(i + 1), p(i)]) o.push(...q, q === top ? tag || 0.4 : tag, ...norm(q === top ? [0, 1, 0] : [q[0] - c[0], 0.55 * r, q[2] - c[2]]))
}
const sway = (k, by) => [Math.sin(k * 2.1) * by, Math.cos(k * 2.9) * by]

/** Each species twice: a detailed mesh for trees near a camera and a light one for the rest. */
function trees() {
  const conifer = (tiers, seg, leaves) => {
    const o = []
    for (let k = 0; k < tiers; k++) { const f = k / (tiers - 1), [x, z] = sway(k + 1, 0.07); tier(o, [x, 0.42 + f * 1.55, z], 0.62 - f * 0.42 + 0.05 * Math.sin(k * 4), 0.75 - f * 0.12, seg, k + 1); if (leaves) sprays(o, [x, 0.5 + f * 1.55, z], [0.52 - f * 0.36, 0.16, 0.52 - f * 0.36], leaves, 0.13 - f * 0.04, k, { droop: 0.6, center: [0, f * 1.5, 0], under: -0.3 }) }
    limb(o, [0, -0.2, 0], [0, 0.7, 0], 0.08, 0.055, 1, 4)
    return o
  }
  // Cedar of the island: a stout bare trunk and an uneven crown of separate shelves.
  const cedar = (shelves, seg, leaves) => {
    const o = []
    limb(o, [0, -0.25, 0], [0.02, 0.5, 0], 0.2, 0.115, 1, 6); limb(o, [0.02, 0.5, 0], [0, 2.7, 0], 0.115, 0.05, 1, 5)
    for (let k = 0; k < shelves; k++) {
      const f = k / (shelves - 1), [x, z] = sway(k * 1.3 + 2, 0.2 * (1 - f * 0.7)), y = 1.05 + f * 1.75
      tier(o, [x, y, z], 0.56 - f * 0.27 + 0.07 * Math.sin(k * 5), 0.62, seg, k + 3)
      if (leaves) sprays(o, [x, y + 0.12, z], [0.56 - f * 0.22, 0.17, 0.56 - f * 0.22], leaves, 0.11, k, { center: [0, y - 0.3, 0], under: -0.2 })
    }
    return o
  }
  // Evergreen oak: broad, overlapping domes of dark leaves on a leaning trunk.
  const broadleaf = (leaves, size) => {
    const o = [], mid = [0, 1.05, 0]
    for (const [c, r, s] of [[[0.12, 1.72, -0.05], [0.42, 0.22, 0.4], 1], [[0.55, 1.36, 0.16], [0.44, 0.2, 0.4], 2], [[-0.44, 1.5, -0.2], [0.46, 0.21, 0.42], 3], [[-0.12, 1.24, 0.46], [0.42, 0.18, 0.36], 4], [[0.1, 1.3, -0.52], [0.36, 0.17, 0.34], 5]]) {
      if (leaves > 20) heart(o, c, r, s)
      sprays(o, c, r, leaves, size, s * 1.7, { center: mid })
    }
    if (leaves < 20) { heart(o, [0, 1.42, 0], [0.62, 0.3, 0.6], 2); limb(o, [0, -0.25, 0], [0.05, 1.2, 0], 0.14, 0.07, 1, 3); return o }
    // A bent trunk that divides low into a few long limbs.
    limb(o, [0, -0.25, 0], [0.09, 0.42, 0.03], 0.15, 0.09, 1, 5); limb(o, [0.09, 0.42, 0.03], [0, 0.85, 0], 0.09, 0.07, 1, 5)
    for (const [b, w] of [[[0.5, 1.3, 0.14], 0.05], [[-0.4, 1.42, -0.16], 0.055], [[-0.1, 1.18, 0.4], 0.04], [[0.1, 1.6, -0.1], 0.05]]) limb(o, [0.01, 0.8, 0], b, w, 0.02, 1, 3)
    return o
  }
  // Persimmon: small, open, with fruit left on the branches.
  const persimmon = (leaves) => {
    const o = [], mid = [0, 0.85, 0]
    for (const [c, r, s] of [[[0.2, 0.95, 0.06], [0.34, 0.26, 0.32], 5], [[-0.22, 0.9, -0.08], [0.32, 0.24, 0.32], 6], [[0, 1.16, -0.05], [0.27, 0.22, 0.26], 7]]) { heart(o, c, r, s); sprays(o, c, r, leaves, leaves > 20 ? 0.09 : 0.16, s, { center: mid }) }
    limb(o, [0, -0.1, 0], [0.03, 0.8, 0], 0.06, 0.04, 1, 4)
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, y = 0.72 + (k * 0.37 % 1) * 0.5, w = 0.5 - Math.abs(y - 0.92) * 0.55
      const c = [Math.cos(a) * w, y, Math.sin(a) * w * 0.85], s = 0.045
      const p = [[s, 0, 0], [0, 0, s], [-s, 0, 0], [0, 0, -s]].map((v) => v.map((x, i) => x + c[i]))
      for (let i = 0; i < 4; i++) { tri(o, p[(i + 1) % 4], p[i], [c[0], c[1] + s, c[2]], 2); tri(o, p[i], p[(i + 1) % 4], [c[0], c[1] - s, c[2]], 2) }
    }
    return o
  }
  // Willow: a low dome with long strands that end at different heights.
  const willow = (W) => {
    const o = []
    heart(o, [0, 1.42, 0], [0.5, 0.36, 0.5], 4)
    for (let k = 0; k < W; k++) {
      const a = k * 2.39996, w = 0.36 + 0.42 * Math.sqrt((k + 0.5) / W), y = 1.72 - 0.42 * (k / W) + 0.06 * Math.sin(k * 5), end = 0.2 + 0.55 * Math.abs(Math.sin(k * 1.9)), t = 0.12
      const p = [Math.cos(a) * w * 0.72, y, Math.sin(a) * w * 0.72], q = [Math.cos(a) * w, y - 0.35, Math.sin(a) * w], n = norm([p[0], 0.45, p[2]]), g = (v, u) => [v[0] - Math.sin(a) * t * u, v[1], v[2] + Math.cos(a) * t * u]
      const tip = [Math.cos(a) * w * 1.02, end, Math.sin(a) * w * 1.02]
      for (const [v, dark] of [[g(p, -1), 0.3], [g(p, 1), 0.3], [g(q, 1), 0], [g(p, -1), 0.3], [g(q, 1), 0], [g(q, -1), 0], [g(q, -1), 0], [g(q, 1), 0], [tip, 0.1]]) o.push(...v, dark, ...n)
    }
    limb(o, [0, -0.1, 0], [0.05, 1.4, 0], 0.1, 0.05, 1, 4)
    return o
  }
  // Red pine: a leaning red trunk with flat layers of needles.
  const pine = (leaves) => {
    const o = []
    limb(o, [0, -0.2, 0], [0.16, 0.85, 0.03], 0.085, 0.06, 1, 5); limb(o, [0.16, 0.85, 0.03], [0.04, 1.75, 0], 0.06, 0.035, 1, 4)
    limb(o, [0.14, 1.0, 0], [0.5, 1.22, 0.1], 0.035, 0.02, 1, 3)
    for (const [c, r, s] of [[[0.03, 1.84, 0], [0.4, 0.17, 0.38], 1], [[0.5, 1.32, 0.1], [0.34, 0.12, 0.3], 2], [[-0.3, 1.5, 0.08], [0.34, 0.13, 0.31], 3]]) { if (leaves > 20) heart(o, c, r, s); sprays(o, c, r, leaves, leaves > 20 ? 0.09 : 0.26, s, { droop: -0.3, center: [0, 1.2, 0], under: -0.15 }) }
    return o
  }
  // Stewartia: a smooth red-brown trunk that forks low, under a thin, light crown.
  const stewartia = (leaves) => {
    const o = []
    limb(o, [0, -0.2, 0], [0.05, 0.6, 0], 0.085, 0.065, 1, 6)
    for (const [b, c] of [[[0.34, 1.45, 0.12], 0.05], [[-0.26, 1.6, -0.1], 0.05], [[0.06, 1.75, -0.2], 0.045]]) limb(o, [0.05, 0.6, 0], b, c, 0.022, 1, 4)
    for (const [c, s] of [[[0.36, 1.5, 0.14], 1], [[-0.3, 1.66, -0.12], 2], [[0.06, 1.88, -0.18], 3]]) sprays(o, c, [0.36, 0.22, 0.34], leaves, leaves > 20 ? 0.09 : 0.25, s * 2.1, { center: [0, 1.4, 0], under: -0.5 })
    return o
  }
  return {
    near: [conifer(8, 14, 34), cedar(7, 12, 42), broadleaf(62, 0.1), persimmon(40), willow(46), pine(52), stewartia(70)],
    far: [conifer(4, 7, 0), cedar(4, 7, 0), broadleaf(6, 0.36), persimmon(6), willow(14), pine(7), stewartia(7)]
  }
}

/** A very old cedar: a wide, twisted, fluted trunk on spreading roots, dead tips at the top, and heavy shelves of leaves. */
function giant() {
  const o = [], S = 22, bend = (y) => [0.16 * Math.sin(y * 0.8), 0.12 * Math.sin(y * 1.1 + 1) - 0.1]
  skin(o, (j, i) => {
    const y = -0.7 + 5.5 * Math.pow(j / 15, 1.15), low = Math.exp(-Math.max(0, y) * 1.5), a = i / S * TAU, t = a + y * 0.33, [bx, bz] = bend(y)
    const w = (0.52 - y * 0.062 + 0.5 * low) * (1 + (0.1 + 0.26 * low) * Math.sin(t * 5) + (0.06 + 0.08 * low) * Math.sin(t * 8 - y * 0.6 + 1) + 0.05 * Math.sin(y * 3.1 + a * 2))
    return [bx + Math.cos(a) * w, y, bz + Math.sin(a) * w]
  }, 15, S, TAG.bark)
  { const [x, z] = bend(4.7); limb(o, [x, 4.4, z], [x + 0.1, 6.1, z], 0.22, 0.03, TAG.bark, 7) }
  for (let k = 0; k < 8; k++) {
    // Roots creep outward and dive into the ground.
    let a = k * TAU / 8 + 0.3 * Math.sin(k * 5), p = [Math.cos(a) * 0.6, 0.42, Math.sin(a) * 0.6], w = 0.2
    for (let q = 0; q < 4; q++) { a += 0.35 * Math.sin(k * 3.7 + q * 2.1); const n = [p[0] + Math.cos(a) * 0.48, [0.16, 0.05, -0.1, -0.5][q], p[2] + Math.sin(a) * 0.48]; limb(o, p, n, w, w * 0.74, TAG.bark, 6); p = n; w *= 0.74 }
  }
  for (const [y, a, l, up] of [[4.5, 0.6, 1.1, 1.2], [4.6, 3.6, 0.7, 1.4], [3.4, 2.2, 0.9, 1.0]]) { const [x, z] = bend(y); limb(o, [x, y, z], [x + Math.cos(a) * l * 0.5, y + up, z + Math.sin(a) * l * 0.5], 0.13, 0.02, TAG.dead, 5) }
  for (const [y, a, l, w] of [[2.1, 0.4, 1.35, 0.72], [2.5, 2.6, 1.45, 0.8], [2.9, 4.5, 1.3, 0.8], [3.4, 1.4, 1.25, 0.82], [3.8, 3.3, 1.2, 0.84], [4.2, 5.4, 1.05, 0.8], [4.7, 0.9, 0.7, 0.78], [5.1, 3.0, 0.5, 0.76], [5.6, 4.8, 0.2, 0.66], [3.1, 5.9, 1.0, 0.7], [3.6, 0.2, 0.75, 0.72], [4.0, 2.4, 0.7, 0.76], [4.5, 4.4, 0.65, 0.78], [2.6, 3.7, 1.0, 0.62]]) {
    const [x, z] = bend(y), c = [x + Math.cos(a) * l, y + 0.42, z + Math.sin(a) * l], q = [x + Math.cos(a) * l * 0.55, y + 0.06, z + Math.sin(a) * l * 0.55]
    limb(o, [x, y - 0.12, z], q, 0.16, 0.1, TAG.bark, 5); limb(o, q, c, 0.1, 0.05, TAG.bark, 4)
    clump(o, c, [w * 0.8, w * 0.34, w * 0.8], y, TAG.dusk, c)
    sprays(o, c, [w * 1.08, w * 0.5, w * 1.08], 120, 0.13, y * 2, { droop: 0.7, center: [x, y - 0.6, z], tag: TAG.foliage, under: -0.4 })
  }
  return o
}

/** Fairy chimneys of soft rock, one unit tall: a pointed cone, a column under a dark cap, and a wide cone with cave windows. */
function chimneys() {
  const column = (o, profile, seed, seg = 14) => {
    const rows = 12, at = (j, i) => {
      const f = j / rows, a = i / seg * TAU, k = Math.min(profile.length - 2, Math.floor(f * (profile.length - 1))), g = f * (profile.length - 1) - k, e = g * g * (3 - 2 * g)
      const w = (profile[k] + (profile[k + 1] - profile[k]) * e) * (1 + 0.09 * Math.sin(a * 5 + seed) + 0.05 * Math.sin(a * 9 + seed * 3 + f * 2) + 0.03 * Math.sin(f * 21))
      return [Math.cos(a) * w + 0.03 * Math.sin(f * 4 + seed), f * 1.12 - 0.12, Math.sin(a) * w + 0.03 * Math.cos(f * 3 + seed)]
    }
    skin(o, at, rows, seg, TAG.rock)
    return at
  }
  const pointed = [], capped = [], cave = []
  column(pointed, [0.38, 0.33, 0.27, 0.2, 0.12, 0.015], 1)
  column(capped, [0.36, 0.3, 0.23, 0.18, 0.14, 0.1], 4); boulder(capped, [0.02, 0.985, 0], [0.19, 0.075, 0.17], 2, TAG.cap, 10, 6)
  const wall = column(cave, [0.42, 0.38, 0.33, 0.27, 0.17, 0.02], 7, 16)
  // Small arched openings, set just outside the wall.
  for (const [j, i, w, h] of [[4, 3, 0.05, 0.11], [4, 5, 0.035, 0.08], [6, 4, 0.036, 0.085], [3, 13, 0.045, 0.1]]) {
    const p = wall(j, i), l = Math.hypot(p[0], p[2]), n = [p[0] / l, 0, p[2] / l], back = (wall(j, i)[0] - wall(j + 1, i)[0]) * n[0] + (wall(j, i)[2] - wall(j + 1, i)[2]) * n[2]
    const arch = [[-1, 0], [1, 0], [1, 0.6], [0.6, 0.9], [0, 1], [-0.6, 0.9], [-1, 0.6]].map(([u, v]) => { const d = 0.022 - back * v * h / 0.0933; return [p[0] - n[2] * u * w + n[0] * d, p[1] + v * h, p[2] + n[0] * u * w + n[2] * d] })
    for (let k = 1; k < arch.length - 1; k++) tri(cave, arch[0], arch[k + 1], arch[k], TAG.black, n)
  }
  return [pointed, capped, cave]
}

/** Things on the forest floor. */
function floor() {
  const stone = [], log = []
  boulder(stone, [0, 0.35, 0], [0.9, 0.8, 0.85], 3, TAG.mossy, 11, 7)
  skin(log, (j, i) => { const f = j / 9, a = i / 9 * TAU, w = (0.3 - f * 0.1) * (1 + 0.12 * Math.sin(a * 4 + f * 3) + (f < 0.12 ? 0.35 : 0)); return [f * 4 - 2, 0.2 + Math.cos(a) * w + 0.05 * Math.sin(f * 7), Math.sin(a) * w + 0.12 * Math.sin(f * 5)] }, 9, 9, TAG.log)
  limb(log, [0.2, 0.3, 0], [0.55, 0.75, 0.25], 0.08, 0.02, TAG.log, 5)
  for (let k = 0; k < 6; k++) { const a = k * 1.05; limb(log, [-1.9, 0.22, 0], [-2.25, 0.22 + Math.cos(a) * 0.5, Math.sin(a) * 0.55], 0.12, 0.02, TAG.log, 4) }
  return { boulder: stone, log }
}

function buildings() {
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
  return { house, lantern }
}

function sacred() {
  const shrine = []
  box(shrine, -0.55, -0.6, -0.5, 0.55, 0.16, 0.55, TAG.stone); box(shrine, -0.4, 0.16, -0.34, 0.4, 0.3, 0.42, TAG.wood)
  box(shrine, -0.29, 0.3, -0.27, 0.29, 0.86, 0.2, TAG.wood); box(shrine, -0.14, 0.34, 0.2, 0.14, 0.72, 0.215, TAG.paper)
  for (const s of [-1, 1]) limb(shrine, [s * 0.29, 0.3, 0.38], [s * 0.29, 0.84, 0.38], 0.028, 0.028, TAG.wood, 4)
  // Long front slope, short back slope.
  const slope = (x) => { sheet(shrine, [-x, 0.76, 0.6], [x, 0.76, 0.6], [x, 0.98, 0.22], [-x, 0.98, 0.22], TAG.copper); sheet(shrine, [-x, 0.98, 0.22], [x, 0.98, 0.22], [x, 1.26, -0.04], [-x, 1.26, -0.04], TAG.copper); sheet(shrine, [x, 0.84, -0.44], [-x, 0.84, -0.44], [-x, 1.26, -0.04], [x, 1.26, -0.04], TAG.copper) }
  slope(0.48)
  for (const s of [-1, 1]) { tri(shrine, [s * 0.29, 0.86, 0.2], [s * 0.29, 0.86, -0.27], [s * 0.29, 1.2, -0.04], TAG.wood) }
  for (const s of [-1, 1]) limb(shrine, [s * 0.4, 1.2, 0.06], [s * 0.44, 1.46, -0.16], 0.02, 0.02, TAG.wood, 4)
  limb(shrine, [-0.5, 1.28, -0.04], [0.5, 1.28, -0.04], 0.04, 0.04, TAG.wood, 5)

  const rock = []
  boulder(rock, [0, 0.1, 0], [0.95, 0.95, 0.9], 1, TAG.rock, 12, 8)
  // The crag: a cluster of rounded towers of the same soft rock, with a flat top at y = 3 for the tengu.
  const crag = []
  const tower = (x, z, rings, seed) => {
    const last = rings.length - 1
    skin(crag, (j, i) => {
      const k = Math.min(j, last), a = i / 14 * TAU, [y, w, lean] = rings[k], u = j > last ? 0 : w * (1 + 0.1 * Math.sin(a * 4 + seed + k * 0.3) + 0.05 * Math.sin(a * 7 + seed * 2))
      return [x + lean + Math.cos(a) * u, y, z + Math.sin(a) * u]
    }, last + 1, 14, TAG.rock)
  }
  tower(0, 0, [[-2.4, 1.9, 0], [-0.6, 1.7, 0], [0.5, 1.42, 0.03], [1.3, 1.1, 0.1], [2.1, 0.84, 0.18], [2.7, 0.72, 0.21], [2.95, 0.6, 0.22], [3, 0.45, 0.22]], 1)
  tower(-1.05, 0.55, [[-2.4, 1.2, 0], [-0.4, 0.98, 0], [0.5, 0.7, 0.03], [1.15, 0.4, 0.05], [1.4, 0.15, 0.06]], 7); tower(1.0, -0.5, [[-2.4, 1.2, 0], [0.2, 0.95, 0], [1.1, 0.7, 0], [1.75, 0.38, 0], [2.05, 0.14, 0]], 13)

  // Tengu: a mountain ascetic's robe, folded wings, a long nose, and a feather fan. Faces +z.
  const tengu = []
  for (const s of [-1, 1]) { limb(tengu, [s * 0.09, 0.05, 0], [s * 0.1, 0.36, 0], 0.045, 0.1, TAG.robe, 5); box(tengu, s * 0.09 - 0.05, 0.04, -0.07, s * 0.09 + 0.05, 0.07, 0.11, TAG.wood); box(tengu, s * 0.09 - 0.045, 0, 0, s * 0.09 + 0.045, 0.04, 0.03, TAG.wood) }
  limb(tengu, [0, 0.3, 0], [0, 0.56, 0], 0.19, 0.13, TAG.robe, 7); limb(tengu, [0, 0.54, 0], [0, 0.82, 0], 0.13, 0.15, TAG.robe, 7); ball(tengu, [0, 0.82, 0], [0.16, 0.06, 0.11], TAG.robe, 7, 4)
  limb(tengu, [0, 0.53, 0], [0, 0.58, 0], 0.145, 0.145, TAG.black, 7)
  limb(tengu, [-0.15, 0.8, 0], [-0.2, 0.52, 0.06], 0.055, 0.075, TAG.robe, 5)
  limb(tengu, [0.15, 0.8, 0], [0.27, 0.66, 0.12], 0.055, 0.07, TAG.robe, 5); limb(tengu, [0.27, 0.66, 0.12], [0.31, 0.78, 0.17], 0.03, 0.025, TAG.red, 4)
  ball(tengu, [0, 0.97, 0.01], [0.1, 0.12, 0.105], TAG.red + HEAD, 8, 6); limb(tengu, [0, 0.965, 0.09], [0, 0.985, 0.3], 0.026, 0.015, TAG.red + HEAD, 5); ball(tengu, [0, 0.985, 0.3], [0.016, 0.016, 0.016], TAG.red + HEAD, 5, 3)
  ball(tengu, [0, 1.0, -0.05], [0.115, 0.12, 0.09], TAG.white + HEAD, 7, 5); box(tengu, -0.045, 1.08, -0.02, 0.045, 1.16, 0.06, TAG.black + HEAD)
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const a = [s * 0.1, 0.82 - k * 0.03, -0.1], b = [s * (0.48 - k * 0.05), 0.98 - k * 0.17, -0.24], c = [s * (0.42 - k * 0.055), 0.72 - k * 0.14, -0.2]
    sheet(tengu, a, b, c, [s * 0.08, 0.7 - k * 0.05, -0.12], TAG.black + WING)
  }
  for (let k = -3; k <= 3; k++) { const a = k * 0.3, x = Math.sin(a), y = Math.cos(a); sheet(tengu, [0.31, 0.8, 0.17], [0.31 + x * 0.17 + y * 0.032, 0.8 + y * 0.17 - x * 0.032, 0.17], [0.31 + x * 0.24, 0.8 + y * 0.24, 0.17], [0.31 + x * 0.17 - y * 0.032, 0.8 + y * 0.17 + x * 0.032, 0.17], TAG.white) }
  return { shrine, rock, crag, tengu }
}

/** Each animal faces +z. `pivot` is head height, head z, and hip height. */
function animals() {
  const four = (o, w, z0, z1, hip, r, tag, foot = tag) => {
    for (const s of [-1, 1]) for (const z of [z0, z1]) {
      const part = (s > 0) === (z > 0) ? LEG_A : LEG_B
      limb(o, [s * w, hip * 0.45, z], [s * w, hip + 0.03, z], r * 0.75, r * 1.25, tag + part, 4); limb(o, [s * w, 0, z + 0.01], [s * w, hip * 0.46, z], r * 0.6, r * 0.75, foot + part, 4)
    }
  }
  const heron = []
  ball(heron, [0, 0.52, -0.03], [0.1, 0.11, 0.22], TAG.white); limb(heron, [0, 0.5, -0.18], [0, 0.42, -0.34], 0.07, 0.015, TAG.white, 5)
  for (const s of [-1, 1]) limb(heron, [s * 0.035, 0, 0], [s * 0.035, 0.45, 0], 0.011, 0.013, TAG.black, 3)
  limb(heron, [0, 0.55, 0.12], [0, 0.72, 0.21], 0.05, 0.03, TAG.white + HEAD, 5); limb(heron, [0, 0.72, 0.21], [0, 0.94, 0.17], 0.03, 0.025, TAG.white + HEAD, 5)
  ball(heron, [0, 0.96, 0.19], [0.036, 0.036, 0.055], TAG.white + HEAD, 6, 4); limb(heron, [0, 0.957, 0.23], [0, 0.94, 0.4], 0.015, 0.003, TAG.beak + HEAD, 4)

  const deer = []
  ball(deer, [0, 0.62, 0], [0.13, 0.15, 0.32], TAG.deer, 8, 6); ball(deer, [0, 0.64, -0.3], [0.06, 0.09, 0.05], TAG.white, 6, 4); four(deer, 0.075, 0.2, -0.21, 0.52, 0.03, TAG.deer)
  limb(deer, [0, 0.66, 0.24], [0, 0.96, 0.42], 0.09, 0.05, TAG.deer + HEAD, 6); ball(deer, [0, 1.0, 0.48], [0.05, 0.055, 0.11], TAG.deer + HEAD, 6, 5)
  for (const s of [-1, 1]) {
    ball(deer, [s * 0.075, 1.05, 0.42], [0.045, 0.022, 0.02], TAG.deer + HEAD, 5, 3)
    limb(deer, [s * 0.03, 1.04, 0.43], [s * 0.13, 1.25, 0.36], 0.013, 0.009, TAG.wood + HEAD, 3); limb(deer, [s * 0.13, 1.25, 0.36], [s * 0.1, 1.42, 0.42], 0.009, 0.004, TAG.wood + HEAD, 3); limb(deer, [s * 0.09, 1.17, 0.39], [s * 0.12, 1.26, 0.48], 0.008, 0.004, TAG.wood + HEAD, 3)
  }

  const fox = []
  ball(fox, [0, 0.36, 0], [0.09, 0.1, 0.25], TAG.fox); four(fox, 0.055, 0.17, -0.17, 0.3, 0.022, TAG.fox, TAG.black); ball(fox, [0, 0.34, 0.2], [0.07, 0.09, 0.07], TAG.white, 6, 4)
  ball(fox, [0, 0.31, -0.4], [0.065, 0.065, 0.2], TAG.fox + WING, 7, 5); ball(fox, [0, 0.29, -0.57], [0.045, 0.045, 0.07], TAG.white + WING, 6, 4)
  ball(fox, [0, 0.52, 0.29], [0.075, 0.068, 0.085], TAG.fox + HEAD, 7, 5); limb(fox, [0, 0.5, 0.33], [0, 0.48, 0.47], 0.042, 0.012, TAG.white + HEAD, 5)
  for (const s of [-1, 1]) limb(fox, [s * 0.045, 0.56, 0.27], [s * 0.06, 0.68, 0.26], 0.032, 0.003, TAG.fox + HEAD, 4)

  // Japanese wolf: the build of a medium dog, with short legs and ears, a dark back, and a hanging tail of even thickness.
  const wolf = []
  ball(wolf, [0, 0.47, -0.04], [0.115, 0.13, 0.33], TAG.wolf, 8, 6); ball(wolf, [0, 0.47, 0.18], [0.12, 0.155, 0.16], TAG.wolf, 8, 6); ball(wolf, [0, 0.535, -0.05], [0.085, 0.085, 0.31], TAG.wolfDark, 7, 5)
  ball(wolf, [0, 0.4, 0.22], [0.075, 0.1, 0.12], TAG.wolfPale, 6, 4); four(wolf, 0.068, 0.2, -0.24, 0.38, 0.03, TAG.wolf)
  limb(wolf, [0, 0.52, -0.31], [0, 0.32, -0.43], 0.046, 0.05, TAG.wolf + WING, 6); limb(wolf, [0, 0.32, -0.43], [0, 0.17, -0.44], 0.05, 0.043, TAG.wolfDark + WING, 6); ball(wolf, [0, 0.17, -0.44], [0.043, 0.03, 0.043], TAG.wolfDark + WING, 6, 4)
  limb(wolf, [0, 0.52, 0.24], [0, 0.68, 0.36], 0.105, 0.075, TAG.wolf + HEAD, 7); ball(wolf, [0, 0.7, 0.39], [0.08, 0.075, 0.095], TAG.wolf + HEAD, 7, 5)
  limb(wolf, [0, 0.685, 0.44], [0, 0.665, 0.57], 0.048, 0.03, TAG.wolfPale + HEAD, 6); ball(wolf, [0, 0.672, 0.575], [0.02, 0.017, 0.017], TAG.black + HEAD, 5, 3)
  for (const s of [-1, 1]) limb(wolf, [s * 0.048, 0.745, 0.36], [s * 0.056, 0.82, 0.355], 0.028, 0.005, TAG.wolfDark + HEAD, 4)

  const tanuki = []
  ball(tanuki, [0, 0.28, 0], [0.13, 0.14, 0.23], TAG.tanuki); four(tanuki, 0.075, 0.13, -0.13, 0.19, 0.03, TAG.black); ball(tanuki, [0, 0.26, -0.29], [0.07, 0.07, 0.13], TAG.tanuki + WING, 6, 5)
  ball(tanuki, [0, 0.38, 0.25], [0.1, 0.085, 0.09], TAG.rabbit + HEAD, 7, 5); limb(tanuki, [0, 0.35, 0.31], [0, 0.34, 0.4], 0.04, 0.018, TAG.rabbit + HEAD, 5)
  for (const s of [-1, 1]) { ball(tanuki, [s * 0.045, 0.39, 0.31], [0.032, 0.024, 0.026], TAG.black + HEAD, 5, 3); ball(tanuki, [s * 0.07, 0.46, 0.23], [0.026, 0.032, 0.015], TAG.black + HEAD, 5, 3) }

  const rabbit = []
  ball(rabbit, [0, 0.2, -0.05], [0.12, 0.15, 0.19], TAG.rabbit); ball(rabbit, [0, 0.19, -0.24], [0.045, 0.045, 0.04], TAG.white + WING, 5, 4); four(rabbit, 0.06, 0.1, -0.1, 0.1, 0.025, TAG.rabbit)
  ball(rabbit, [0, 0.36, 0.13], [0.075, 0.075, 0.095], TAG.rabbit + HEAD, 7, 5)
  for (const s of [-1, 1]) ball(rabbit, [s * 0.035, 0.52, 0.08], [0.024, 0.12, 0.016], TAG.rabbit + HEAD, 5, 4)

  const duck = []
  ball(duck, [0, 0.06, 0], [0.13, 0.11, 0.24], TAG.stone, 8, 5); limb(duck, [0, 0.1, -0.18], [0, 0.17, -0.31], 0.06, 0.01, TAG.black, 4); ball(duck, [0, 0.09, 0.17], [0.09, 0.09, 0.08], TAG.wood, 6, 4)
  limb(duck, [0, 0.1, 0.17], [0, 0.26, 0.21], 0.045, 0.04, TAG.green + HEAD, 5); ball(duck, [0, 0.29, 0.23], [0.052, 0.052, 0.065], TAG.green + HEAD, 6, 4); limb(duck, [0, 0.28, 0.28], [0, 0.27, 0.37], 0.03, 0.016, TAG.beak + HEAD, 4)

  // Flat-bottomed wooden boat with a pole laid inside. All of it rocks around the waterline.
  const boat = [], rib = [], N = 8
  for (let i = 0; i <= N; i++) { const f = i / N * 2 - 1, w = 0.34 * (1 - Math.pow(Math.abs(f), 3.2) * 0.72), y = 0.24 + 0.16 * Math.pow(Math.abs(f), 2.6), b = -0.07 + 0.17 * Math.pow(Math.abs(f), 4); rib.push({ z: f, w, y, b }) }
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const a = rib[i], b = rib[i + 1], T = TAG.wood + HEAD
    sheet(boat, [s * a.w, a.y, a.z], [s * b.w, b.y, b.z], [s * b.w * 0.72, b.b, b.z], [s * a.w * 0.72, a.b, a.z], T)
    limb(boat, [s * a.w, a.y, a.z], [s * b.w, b.y, b.z], 0.025, 0.025, TAG.rope + HEAD, 4)
    if (s > 0) sheet(boat, [-a.w * 0.72, a.b + 0.02, a.z], [a.w * 0.72, a.b + 0.02, a.z], [b.w * 0.72, b.b + 0.02, b.z], [-b.w * 0.72, b.b + 0.02, b.z], T)
  }
  for (const i of [0, N]) { const a = rib[i]; sheet(boat, [-a.w, a.y, a.z], [a.w, a.y, a.z], [a.w * 0.72, a.b, a.z], [-a.w * 0.72, a.b, a.z], TAG.wood + HEAD) }
  for (const z of [-0.42, 0.38]) box(boat, -0.3, 0.13, z - 0.07, 0.3, 0.17, z + 0.07, TAG.rope + HEAD)
  limb(boat, [0.12, 0.2, -0.95], [-0.08, 0.3, 1.1], 0.018, 0.014, TAG.rope + HEAD, 4)
  return {
    heron: { mesh: heron, pivot: [0.56, 0.1, 0.4] }, deer: { mesh: deer, pivot: [0.68, 0.24, 0.52] }, fox: { mesh: fox, pivot: [0.42, 0.18, 0.3] },
    wolf: { mesh: wolf, pivot: [0.52, 0.24, 0.38] }, tanuki: { mesh: tanuki, pivot: [0.32, 0.16, 0.19] }, rabbit: { mesh: rabbit, pivot: [0.26, 0.06, 0.1] }, duck: { mesh: duck, pivot: [0.12, 0.17, 0] }, boat: { mesh: boat, pivot: [0, 0, 0] }
  }
}

export function models() {
  const { tengu, ...stage } = sacred()
  return { trees: trees(), giant: giant(), chimneys: chimneys(), ...floor(), ...buildings(), ...stage, animals: { ...animals(), tengu: { mesh: tengu, pivot: [0.88, 0, 0.3] } } }
}
