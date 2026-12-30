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
  log: 25
}
export const PALETTE = [
  [0.42, 0.38, 0.31], [0.085, 0.08, 0.085], [0.3, 0.28, 0.25], [0.5, 0.4, 0.25], [0.12, 0.115, 0.1], [0.17, 0.105, 0.06], [0.5, 0.39, 0.19], [0.78, 0.76, 0.7],
  [0.185, 0.17, 0.152], [0.74, 0.74, 0.72], [0.03, 0.03, 0.035], [0.44, 0.17, 0.045], [0.27, 0.145, 0.065], [0.15, 0.115, 0.08], [0.46, 0.06, 0.035], [0.52, 0.46, 0.33],
  [0.33, 0.25, 0.17], [0.03, 0.12, 0.07], [0.12, 0.2, 0.16], [0.15, 0.085, 0.052], [0.5, 0.34, 0.08], [0.035, 0.07, 0.03],
  [0.2, 0.165, 0.12], [0.085, 0.072, 0.058], [0.34, 0.29, 0.22], [0.1, 0.065, 0.04]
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
const ROUND = FACES.flatMap(([a, b, c]) => { const [p, q, r] = [ICO[a], ICO[b], ICO[c]], m = (u, v) => norm(u.map((x, i) => x + v[i])), [x, y, z] = [m(p, q), m(q, r), m(r, p)]; return [[p, x, z], [x, q, y], [z, y, r], [x, y, z]] })
const COARSE = FACES.map((f) => f.map((i) => ICO[i]))
/** `fine` gives the same shape a rounder outline; the coarse one is a little larger, so both look equally big. */
function clump(o, c, r, seed, tag = 0, center = [0, 1, 0], fine = false) {
  for (const f of fine ? ROUND : COARSE) for (const d of f) {
    const k = rough(d, seed) * (fine ? 1 : 1.07), p = [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k]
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
function boulder(o, c, r, seed, tag, seg = 8, rows = 5) {
  skin(o, (j, i) => {
    const a = i / seg * TAU, b = (1 - j / rows) * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    const k = 1 + 0.17 * Math.sin(d[0] * 3.1 + seed * 5) * Math.cos(d[2] * 2.7 + seed) + 0.1 * Math.sin(d[1] * 5 + d[0] * 4 + seed * 2)
    return d.map((v, q) => c[q] + v * r[q] * k)
  }, rows, seg, tag)
}

/** One smooth, bell-shaped tier of a conifer: a round tip, a full skirt, and a soft lower edge. */
function bell(o, [x, y, z], r, tall, seg, fine) {
  const profile = fine ? [[0, 1], [0.24, 0.86], [0.66, 0.42], [1, 0.05], [0.86, -0.06]] : [[0, 1.02], [0.62, 0.5], [1.05, 0]]
  const at = ([w, h], i) => { const a = i / seg * TAU, k = r * w * (1 + 0.05 * Math.sin(a * 3 + y * 5)); return [x + Math.cos(a) * k, y + h * tall, z + Math.sin(a) * k] }
  const put = ([w, h], i) => { const a = i / seg * TAU, up = h < 0 ? -0.5 : 0.35 + 0.9 * (1 - w); o.push(...at([w, h], i), 0, ...norm([Math.cos(a) * Math.min(1, w + 0.1), up, Math.sin(a) * Math.min(1, w + 0.1)])) }
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < seg; i++) {
    const [p, q] = [profile[j], profile[j + 1]]
    put(p, i); put(q, i + 1); put(q, i)
    if (j) { put(p, i); put(p, i + 1); put(q, i + 1) }
  }
}

/** Each species twice, in the same outline: a rounder mesh for trees near a camera and a light one for the rest. */
function trees() {
  const build = (fine) => {
    const seg = fine ? 11 : 6, bark = fine ? 7 : 3
    const crown = (o, list, center) => { for (const [c, r, s] of list) clump(o, c, r, s, 0, center, fine) }
    const conifer = [], cedar = [], broadleaf = [], persimmon = [], willow = [], pine = [], stewartia = []

    // A wide tree of three full tiers.
    for (const [y, tall, r] of [[0.4, 1.0, 0.64], [0.98, 0.88, 0.49], [1.5, 0.82, 0.32]]) bell(conifer, [0, y, 0], r, tall, seg, fine)
    limb(conifer, [0, -0.2, 0], [0, 0.55, 0], 0.085, 0.07, 1, bark)

    // Cedar of the island: a bare red-brown trunk under a tall, rounded crown.
    for (const [y, tall, r, x] of [[1.0, 0.95, 0.46, 0.03], [1.5, 0.9, 0.41, -0.03], [2.0, 0.86, 0.33, 0.02], [2.46, 0.78, 0.23, 0]]) bell(cedar, [x, y, 0], r, tall, seg, fine)
    limb(cedar, [0, -0.25, 0], [0, 1.2, 0], 0.15, 0.08, 1, bark)

    // Evergreen oak: a broad dome of a few large, round clumps.
    crown(broadleaf, [[[0, 1.5, 0], [0.6, 0.44, 0.58], 1], [[0.44, 1.2, 0.14], [0.46, 0.34, 0.46], 2], [[-0.42, 1.24, -0.12], [0.47, 0.35, 0.48], 3]], [0, 1.15, 0])
    limb(broadleaf, [0, -0.25, 0], [0.03, 1.1, 0], 0.13, 0.08, 1, bark)

    // Persimmon: small, open, with fruit left on the branches.
    crown(persimmon, [[[0.2, 0.95, 0.06], [0.36, 0.3, 0.34], 5], [[-0.22, 0.88, -0.08], [0.33, 0.27, 0.34], 6], [[0, 1.16, -0.05], [0.29, 0.25, 0.28], 7]], [0, 0.9, 0])
    limb(persimmon, [0, -0.1, 0], [0.03, 0.8, 0], 0.06, 0.04, 1, 4)
    for (let k = 0; fine && k < 9; k++) {
      const a = k * 2.4, y = 0.72 + (k * 0.37 % 1) * 0.5, w = 0.52 - Math.abs(y - 0.92) * 0.55, s = 0.05
      const c = [Math.cos(a) * w, y, Math.sin(a) * w * 0.85], p = [[s, 0, 0], [0, 0, s], [-s, 0, 0], [0, 0, -s]].map((v) => v.map((x, i) => x + c[i]))
      for (let i = 0; i < 4; i++) { tri(persimmon, p[(i + 1) % 4], p[i], [c[0], c[1] + s, c[2]], 2); tri(persimmon, p[i], p[(i + 1) % 4], [c[0], c[1] - s, c[2]], 2) }
    }

    // Willow: a round head with long, soft lobes that hang to different heights.
    crown(willow, [[[0, 1.42, 0], [0.62, 0.42, 0.62], 4]], [0, 1.1, 0])
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, low = 0.3 * Math.abs(Math.sin(k * 1.9)); crown(willow, [[[Math.cos(a) * 0.52, 0.98 + low * 0.5, Math.sin(a) * 0.52], [0.2, 0.56 - low * 0.5, 0.2], k]], [0, 1.1, 0]) }
    limb(willow, [0, -0.1, 0], [0.05, 1.3, 0], 0.1, 0.06, 1, bark)

    // Red pine: a leaning red trunk with flat, round cushions of needles.
    crown(pine, [[[0.03, 1.86, 0], [0.44, 0.19, 0.42], 1], [[0.5, 1.33, 0.1], [0.36, 0.14, 0.33], 2], [[-0.3, 1.5, 0.08], [0.36, 0.15, 0.33], 3]], [0, 1.2, 0])
    limb(pine, [0, -0.2, 0], [0.16, 0.85, 0.03], 0.085, 0.06, 1, bark); limb(pine, [0.16, 0.85, 0.03], [0.04, 1.75, 0], 0.06, 0.035, 1, 4)
    limb(pine, [0.14, 1.0, 0], [0.5, 1.22, 0.1], 0.035, 0.02, 1, 3)

    // Stewartia: a smooth red-brown trunk that forks low, with a small round crown on each branch.
    limb(stewartia, [0, -0.2, 0], [0.05, 0.6, 0], 0.09, 0.07, 1, bark)
    for (const [x, y, z, s] of [[0.36, 1.5, 0.14, 1], [-0.32, 1.66, -0.12, 2], [0.06, 1.95, -0.16, 3]]) { limb(stewartia, [0.05, 0.6, 0], [x, y, z], 0.05, 0.03, 1, 4); crown(stewartia, [[[x, y, z], [0.33, 0.25, 0.32], s]], [0, 1.45, 0]) }
    return [conifer, cedar, broadleaf, persimmon, willow, pine, stewartia]
  }
  return { near: build(true), far: build(false) }
}

/** A very old cedar: a wide, leaning trunk on spreading roots, under a few heavy, round cushions of leaves. */
function giant() {
  const o = [], S = 16, bend = (y) => [0.16 * Math.sin(y * 0.8), 0.12 * Math.sin(y * 1.1 + 1) - 0.1]
  skin(o, (j, i) => {
    const y = -0.7 + 5.7 * Math.pow(j / 10, 1.15), low = Math.exp(-Math.max(0, y) * 1.5), a = i / S * TAU, [bx, bz] = bend(y)
    const w = (0.54 - y * 0.07 + 0.5 * low) * (1 + (0.04 + 0.2 * low) * Math.sin((a + y * 0.25) * 5))
    return [bx + Math.cos(a) * w, y, bz + Math.sin(a) * w]
  }, 10, S, TAG.bark)
  for (let k = 0; k < 6; k++) {
    // Roots spread out and go into the ground.
    const a = k * TAU / 6 + 0.3 * Math.sin(k * 5), at = (d, y, turn) => [Math.cos(a + turn) * d, y, Math.sin(a + turn) * d], turn = 0.25 * Math.sin(k * 3.7)
    limb(o, at(0.5, 0.5, 0), at(1.2, 0.12, turn), 0.25, 0.17, TAG.bark, 7); limb(o, at(1.2, 0.12, turn), at(1.95, -0.35, turn * 1.6), 0.17, 0.08, TAG.bark, 7)
  }
  for (const [y, a, l, w] of [[2.5, 0.4, 1.2, 0.9], [2.8, 2.6, 1.3, 1.0], [3.1, 4.7, 1.15, 0.95], [3.7, 1.5, 0.8, 1.05], [4.0, 3.7, 0.8, 1.05], [4.3, 5.6, 0.65, 1.0], [5.0, 1.0, 0.1, 1.0]]) {
    const [x, z] = bend(y), c = [x + Math.cos(a) * l, y + 0.4, z + Math.sin(a) * l]
    if (l > 0.5) limb(o, [x, y - 0.15, z], c, 0.17, 0.09, TAG.bark, 6)
    clump(o, c, [w, w * 0.72, w], y, TAG.foliage, [x, y - 0.3, z], true)
  }
  return o
}

/** Things on the forest floor. */
function floor() {
  const stone = [], log = []
  boulder(stone, [0, 0.35, 0], [0.9, 0.8, 0.85], 3, TAG.mossy)
  // A plain round trunk with one stump of a branch and closed ends.
  skin(log, (j, i) => { const f = Math.min(1, Math.max(0, (j - 1) / 4)), a = i / 8 * TAU, w = j === 0 || j === 6 ? 0 : 0.31 - f * 0.1; return [f * 4 - 2, 0.2 + Math.cos(a) * w, Math.sin(a) * w + 0.1 * Math.sin(f * 4)] }, 6, 8, TAG.log)
  limb(log, [0.2, 0.3, 0.05], [0.5, 0.65, 0.25], 0.09, 0.06, TAG.log, 6)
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

  // Bare rock: flat faces, narrower toward the top.
  const stone = (seed, tall) => {
    const o = [], p = ICO.map((d, i) => { const k = 0.82 + 0.36 * Math.abs(Math.sin(i * 12.9 + seed * 4.1)); return [d[0] * k * (1 - d[1] * 0.18), Math.max(-0.6, d[1] * k) * tall, d[2] * k * (1 - d[1] * 0.18)] })
    for (const [a, b, c] of FACES) tri(o, p[a], p[b], p[c], TAG.rock)
    return o
  }
  const rock = stone(1, 1)
  // The crag: uneven, stepped ledges that narrow to a flat top at y = 3.
  const crag = []
  const jag = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v) }
  const tower = (x, z, rings, seed) => {
    const S = 8, at = (j, i) => { const k = i % S, [y, r, lean] = rings[j], a = (k + 0.5 * jag(j + seed, k)) / S * TAU, u = r * (0.72 + 0.5 * jag(j * 3 + seed, k + 20)), rise = j === rings.length - 1 ? 0 : (jag(j + seed, k + 40) - 0.5) * 0.45; return [x + lean + Math.cos(a) * u, y + rise, z + Math.sin(a) * u] }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < S; i++) quad(crag, at(j, i + 1), at(j, i), at(j + 1, i), at(j + 1, i + 1), TAG.rock)
    const [y, , lean] = rings[rings.length - 1]
    for (let i = 0; i < S; i++) tri(crag, at(rings.length - 1, i + 1), at(rings.length - 1, i), [x + lean, y + 0.02, z], TAG.rock)
  }
  tower(0, 0, [[-2.4, 1.9, 0], [0, 1.6, 0], [0.9, 1.3, 0.05], [1.5, 0.95, 0.1], [2.3, 0.85, 0.2], [3, 0.55, 0.22]], 1)
  tower(-1.0, 0.5, [[-2.4, 1.2, 0], [0.2, 0.95, 0], [1.1, 0.4, 0.05]], 7); tower(1.0, -0.5, [[-2.4, 1.2, 0], [0.7, 0.9, 0], [1.9, 0.35, 0]], 13)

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
  return { trees: trees(), giant: giant(), ...floor(), ...buildings(), ...stage, animals: { ...animals(), tengu: { mesh: tengu, pivot: [0.88, 0, 0.3] } } }
}
