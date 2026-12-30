// ABOUTME: Builds every mesh in the landscape from simple solids: trees, houses, animals, the boat, and the shrine.
// ABOUTME: A vertex is x, y, z, tag, normal. The tag picks a color; tags above 32 also name a moving part.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }
const TAU = Math.PI * 2

/** Colors by tag. The first four are the walls, roofs, stone, and lit windows of the houses. */
export const TAG = {
  wall: 0, roof: 1, stone: 2, lit: 3, vermilion: 4, wood: 5, rope: 6, paper: 7, rock: 8, white: 9, black: 10,
  fox: 11, deer: 12, tanuki: 13, red: 14, robe: 15, rabbit: 16, green: 17, copper: 18, bark: 19, beak: 20, foliage: 21, wolf: 22, wolfDark: 23, wolfPale: 24
}
export const PALETTE = [
  [0.42, 0.38, 0.31], [0.085, 0.08, 0.085], [0.3, 0.28, 0.25], [0.5, 0.4, 0.25], [0.36, 0.062, 0.028], [0.17, 0.105, 0.06], [0.5, 0.39, 0.19], [0.78, 0.76, 0.7],
  [0.185, 0.17, 0.152], [0.74, 0.74, 0.72], [0.03, 0.03, 0.035], [0.44, 0.17, 0.045], [0.27, 0.145, 0.065], [0.15, 0.115, 0.08], [0.46, 0.06, 0.035], [0.52, 0.46, 0.33],
  [0.33, 0.25, 0.17], [0.03, 0.12, 0.07], [0.12, 0.2, 0.16], [0.13, 0.075, 0.045], [0.5, 0.34, 0.08], [0.035, 0.07, 0.03],
  [0.2, 0.165, 0.12], [0.085, 0.072, 0.058], [0.34, 0.29, 0.22]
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

function cone(o, y0, y1, r, turn, seg = 7) {
  const ring = (k) => { const a = (k + turn) / seg * TAU; return [Math.cos(a) * r, y0, Math.sin(a) * r] }
  for (let k = 0; k < seg; k++) {
    const a = ring(k), b = ring(k + 1), top = [0, y1, 0]
    for (const p of [top, b, a]) o.push(...p, 0, ...norm(p === top ? [a[0] + b[0], 1, a[2] + b[2]] : [p[0], 0.35 * r, p[2]]))
  }
}

function trees() {
  const conifer = []
  for (const [y0, y1, r, turn] of [[0.35, 1.35, 0.62, 0], [0.95, 1.85, 0.47, 0.5], [1.5, 2.35, 0.3, 0.2]]) cone(conifer, y0, y1, r, turn)
  limb(conifer, [0, 0, 0], [0, 0.5, 0], 0.07, 0.07, 1, 4)

  // Cedar: a tall, narrow spire above a bare trunk.
  const cedar = []
  for (const [y0, y1, r, turn] of [[0.75, 1.9, 0.42, 0], [1.35, 2.6, 0.36, 0.4], [2.05, 3.2, 0.27, 0.1], [2.7, 3.7, 0.17, 0.6]]) cone(cedar, y0, y1, r, turn, 6)
  limb(cedar, [0, 0, 0], [0, 1, 0], 0.085, 0.06, 1, 4)

  const broadleaf = []
  const mid = [0, 1.25, 0]
  clump(broadleaf, [0.02, 1.42, 0], [0.61, 0.55, 0.61], 1, 0, mid); clump(broadleaf, [0.36, 1.08, 0.16], [0.49, 0.39, 0.5], 2, 0, mid)
  clump(broadleaf, [-0.36, 1.1, -0.1], [0.48, 0.4, 0.52], 3, 0, mid)
  limb(broadleaf, [0, 0, 0], [0, 1, 0], 0.09, 0.06, 1, 4)

  // Persimmon: small, open, with fruit left on the branches.
  const persimmon = []
  clump(persimmon, [0.2, 0.95, 0.06], [0.36, 0.3, 0.34], 5, 0, [0, 0.9, 0]); clump(persimmon, [-0.22, 0.88, -0.08], [0.33, 0.27, 0.34], 6, 0, [0, 0.9, 0])
  clump(persimmon, [0.0, 1.16, -0.05], [0.29, 0.25, 0.28], 7, 0, [0, 0.9, 0])
  limb(persimmon, [0, 0, 0], [0.03, 0.8, 0], 0.06, 0.04, 1, 4)
  for (let k = 0; k < 13; k++) {
    const a = k * 2.4, y = 0.72 + (k * 0.37 % 1) * 0.56, r = 0.5 - Math.abs(y - 0.92) * 0.55
    const c = [Math.cos(a) * r, y, Math.sin(a) * r * 0.85], s = 0.05
    const p = [[s, 0, 0], [0, 0, s], [-s, 0, 0], [0, 0, -s]].map((v) => v.map((x, i) => x + c[i]))
    for (let i = 0; i < 4; i++) { tri(persimmon, p[(i + 1) % 4], p[i], [c[0], c[1] + s, c[2]], 2); tri(persimmon, p[i], p[(i + 1) % 4], [c[0], c[1] - s, c[2]], 2) }
  }

  // Willow: a low dome with long strands that end at different heights.
  const willow = [], W = 14
  const at = (k, r, y) => [Math.cos(k / W * TAU) * r, y, Math.sin(k / W * TAU) * r]
  const out = (p, up) => norm([p[0], up, p[2]])
  const put = (p, up) => willow.push(...p, 0, ...out(p, up))
  for (let k = 0; k < W; k++) {
    const bump = (i) => 0.9 + 0.16 * Math.sin(i % W * 2.4)
    const a = at(k, 0.44 * bump(k), 1.7), b = at(k + 1, 0.44 * bump(k + 1), 1.7), c = at(k, 0.76 * bump(k), 1.3), d = at(k + 1, 0.76 * bump(k + 1), 1.3)
    put([0, 1.9, 0], 1); put(b, 1.2); put(a, 1.2)
    put(a, 1.2); put(b, 1.2); put(d, 0.4); put(a, 1.2); put(d, 0.4); put(c, 0.4)
    const e = at(k + 0.5, 0.84 * bump(k), 0.22 + 0.42 * Math.abs(Math.sin(k * 1.9)))
    put(c, 0.4); put(d, 0.4); put(e, -0.1)
    const f = at(k, 0.6, 1.4), g = at(k + 1, 0.6, 1.4), h = at(k + 0.5, 0.62, 0.3 + 0.35 * Math.abs(Math.cos(k * 2.3)))
    put(f, 0.2); put(g, 0.2); put(h, -0.1)
  }
  limb(willow, [0, 0, 0], [0.05, 1.4, 0], 0.09, 0.05, 1, 4)

  // Red pine: a leaning red trunk with flat layers of needles.
  const pine = []
  limb(pine, [0, 0, 0], [0.16, 0.85, 0.03], 0.08, 0.06, 1, 5); limb(pine, [0.16, 0.85, 0.03], [0.04, 1.75, 0], 0.06, 0.035, 1, 4)
  limb(pine, [0.14, 1.0, 0], [0.5, 1.22, 0.1], 0.035, 0.02, 1, 3)
  for (const [c, r, s] of [[[0.03, 1.86, 0], [0.42, 0.2, 0.4], 1], [[0.5, 1.33, 0.1], [0.36, 0.14, 0.32], 2], [[-0.3, 1.5, 0.08], [0.36, 0.15, 0.33], 3]]) clump(pine, c, r, s, 0, [0, 1.2, 0])
  return [conifer, cedar, broadleaf, persimmon, willow, pine]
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
  // Gate: the trail runs along z.
  const torii = []
  for (const s of [-1, 1]) { limb(torii, [s * 0.72, -0.4, 0], [s * 0.62, 1.62, 0], 0.085, 0.07, TAG.vermilion, 6); limb(torii, [s * 0.725, -0.4, 0], [s * 0.715, 0.12, 0], 0.11, 0.11, TAG.black, 6) }
  box(torii, -0.82, 1.2, -0.045, 0.82, 1.31, 0.045, TAG.vermilion)
  box(torii, -0.05, 1.31, -0.04, 0.05, 1.58, 0.04, TAG.vermilion)
  // The top beam rises a little toward both ends.
  const beam = (y, t, w, d, tag) => {
    for (let i = -3; i < 3; i++) {
      const X = (k) => k / 3 * w, Y = (k) => y + Math.pow(Math.abs(k / 3), 2.2) * 0.13
      const [x0, x1, a, b] = [X(i), X(i + 1), Y(i), Y(i + 1)]
      quad(torii, [x0, a, d], [x1, b, d], [x1, b + t, d], [x0, a + t, d], tag); quad(torii, [x1, b, -d], [x0, a, -d], [x0, a + t, -d], [x1, b + t, -d], tag)
      quad(torii, [x0, a + t, d], [x1, b + t, d], [x1, b + t, -d], [x0, a + t, -d], tag); quad(torii, [x0, a, -d], [x1, b, -d], [x1, b, d], [x0, a, d], tag)
      if (i === -3) quad(torii, [x0, a, -d], [x0, a, d], [x0, a + t, d], [x0, a + t, -d], tag)
      if (i === 2) quad(torii, [x1, b, d], [x1, b, -d], [x1, b + t, -d], [x1, b + t, d], tag)
    }
  }
  beam(1.56, 0.11, 1.0, 0.075, TAG.vermilion); beam(1.67, 0.07, 1.08, 0.11, TAG.black)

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

  // Great cedar with a sacred rope and paper streamers.
  const sugi = []
  limb(sugi, [0, -0.5, 0], [0, 0.55, 0], 0.62, 0.42, TAG.bark, 9); limb(sugi, [0, 0.55, 0], [0, 4.4, 0], 0.42, 0.2, TAG.bark, 9)
  for (let k = 0; k < 11; k++) {
    const p = (i) => { const a = i / 11 * TAU; return [Math.cos(a) * 0.45, 1.3 + 0.05 * Math.sin(a * 2), Math.sin(a) * 0.45] }
    limb(sugi, p(k), p(k + 1), 0.085, 0.085, TAG.rope, 5)
    if (k % 2 === 0) {
      const [x, y, z] = p(k + 0.5), t = [-z * 0.16, 0, x * 0.16], o = 1.12
      const at = (u, v) => [x * o + t[0] * u, y + v, z * o + t[2] * u]
      sheet(sugi, at(-0.7, -0.05), at(0.5, -0.05), at(0.5, -0.24), at(-0.7, -0.24), TAG.paper); sheet(sugi, at(-0.3, -0.24), at(0.9, -0.24), at(0.9, -0.44), at(-0.3, -0.44), TAG.paper)
    }
  }
  // Ragged, drooping layers of needles, offset a little so the tree looks old.
  for (let k = 0; k < 8; k++) {
    const f = k / 7, y = 2.1 + f * 3.5, r = 1.2 - f * 0.86, cx = Math.sin(k * 2.1) * 0.13 * (1 - f), cz = Math.cos(k * 2.9) * 0.13 * (1 - f), seg = 12
    const p = (i) => { const a = (i + k * 0.4) / seg * TAU, w = r * (i % 2 ? 0.7 : 1.05) * (0.9 + 0.2 * Math.sin(i % seg * 2.3 + k)); return [cx + Math.cos(a) * w, y - (i % 2 ? 0 : 0.2), cz + Math.sin(a) * w] }
    const top = [cx * 0.5, y + 1.15 - f * 0.25, cz * 0.5]
    for (let i = 0; i < seg; i++) for (const q of [top, p(i + 1), p(i)]) sugi.push(...q, TAG.foliage, ...norm(q === top ? [0, 1, 0] : [q[0] - cx, 0.5 * r, q[2] - cz]))
  }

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
  return { torii, shrine, sugi, rock, crag, tengu }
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
  return { trees: trees(), ...buildings(), ...stage, animals: { ...animals(), tengu: { mesh: tengu, pivot: [0.88, 0, 0.3] } } }
}
