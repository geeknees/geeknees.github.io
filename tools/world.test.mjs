// ABOUTME: Checks the generated landscape: what stands where, and that it is the same on every visit.
// ABOUTME: Run with `node --test tools/world.test.mjs`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildWorld, SPECIES, MOUNTAIN, LAKE_LEVEL, TERRACE, FIELD, SHORE, ISLAND } from '../assets/world.js'
import { cameraPath, restingCamera, lensScale, onScreen } from '../assets/camera.js'
import { NORTH, LATITUDE, MOON, poleHeight, skyMatrix, direction } from '../assets/sky.js'
import { pose, boatPose } from '../assets/life.js'
import { models, PALETTE } from '../assets/models.js'

const main = readFileSync(new URL('../assets/main.js', import.meta.url), 'utf8')
// The subjects live in the page script, so read their places from there.
const subjects = [...main.matchAll(/slug: '[^']+', at: \[([-\d]+), ([-\d]+)\],(?: sign: \[([-.\d]+), ([-.\d]+)\],)? color: \[(\d+), (\d+), (\d+)\]/g)]
  .map(([, x, z, u, v, ...c]) => ({ at: [+x, +z], ...(u && { sign: [+u, +v] }), color: c.map(Number) }))
const views = [[1, 1.6], [1, 0.46], [2, 1.6], [3, 1.6], [4, 1.6]].map(([p, aspect]) => restingCamera(p, aspect).eye)
const options = { size: 512, patch: 264, trees: 6000, posts: 46, subjects, clear: cameraPath(), views }
const world = buildWorld(options)
const { at: [fieldX, fieldZ], half } = TERRACE
const cell = (x, z) => Math.round((z + 160) / 320 * 511) * 512 + Math.round((x + 160) / 320 * 511)
const trees = Array.from({ length: world.trees.length / 6 }, (_, i) => world.trees.subarray(i * 6, i * 6 + 6))
const texel = (x, z) => Math.round((z - fieldZ + half) / (2 * half) * (world.patch.n - 1)) * world.patch.n + Math.round((x - fieldX + half) / (2 * half) * (world.patch.n - 1))
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])

test('one lantern per post, for any number of posts', () => {
  assert.equal(world.lanterns.length, 46)
  assert.equal(new Set(world.lanterns.map(String)).size, 46)
  assert.equal(buildWorld({ ...options, trees: 0, posts: 90 }).lanterns.length, 90)
})

test('all nine subjects have fields of their own', () => {
  assert.equal(subjects.length, 9)
  const count = new Array(9).fill(0)
  for (const s of world.patch.subject) if (s >= 0) count[s]++
  assert.ok(Math.min(...count) > 60, String(count))
})

test('every label stands in a field of its own subject, inside the frame on wide screens', () => {
  const { patch, signs } = world
  signs.forEach(([x, z], i) => {
    assert.equal(patch.subject[texel(x, z)], i)
    for (const [w, h, text] of [[1280, 657, 480], [1280, 800, 480], [1440, 900, 488], [1920, 1080, 496]]) {
      const { eye, at, lens } = restingCamera(2, w / h), y = world.groundAt(x, z) + 3.2
      const [sx, sy] = onScreen([x - eye[0], y - eye[1], z - eye[2]], eye, at, lensScale(lens, w / h), [0.22, 0])
      const px = (sx + 1) * w / 2, py = (1 - sy) * h / 2
      assert.ok(px > text + 20 && px < w - 170 && py > 74 && py < h - 40, `${i} at ${w}x${h}: ${px} ${py}`)
    }
  })
})

test('rice, flooded fields, and ponds all appear', () => {
  const kinds = new Set()
  world.patch.subject.forEach((s, k) => { if (s >= 0) kinds.add(world.patch.plot[k * 4]) })
  assert.deepEqual([...kinds].sort((a, b) => a - b), [0, 127, 254])
})

test('the terraces cover much more ground than their first version did', () => {
  const cellArea = (2 * half / (world.patch.n - 1)) ** 2, planted = world.patch.subject.filter((s) => s >= 0).length * cellArea
  assert.ok(planted > 1.4 * 1185, String(planted))
})

test('the first scene never shows the terraces, also while the page fades in and the scroll begins', () => {
  // Every field is out of the frame or behind the cloud that fills its valley. Nine units of it let about 10% through.
  const { patch } = world, cells = []
  for (let k = 0; k < patch.n * patch.n; k += 7) if (patch.subject[k] >= 0) cells.push([fieldX - half + k % patch.n * 2 * half / (patch.n - 1), patch.h[k], fieldZ - half + Math.floor(k / patch.n) * 2 * half / (patch.n - 1)])
  for (const aspect of [2.2, 1.95, 1.6, 1, 0.46]) for (const p of [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1]) for (const [aside, rise] of p ? [[0, 0]] : [[0, 0], [16, 12], [-3.4, 0]]) {
    const { eye, at, lens } = restingCamera(p, aspect), away = [eye[0] - at[0], eye[2] - at[2]], l = Math.hypot(...away)
    const from = [eye[0] + away[1] / l * aside, eye[1] + rise, eye[2] - away[0] / l * aside], shift = p < 0.5 ? 0 : 0.22
    for (const c of cells) {
      const ray = c.map((v, i) => v - from[i]), [sx, sy, w] = onScreen(ray, from, at, lensScale(lens, aspect), [aspect > 1 ? shift : 0, 0])
      if (w < 0 || Math.abs(sx) > 1.02 || Math.abs(sy) > 1.3) continue
      let cloud = 0
      const length = Math.hypot(...ray)
      for (let f = 0.005; f < 1; f += 0.01) { const y = from[1] + ray[1] * f; if (y > 6 && y < 20 && Math.hypot(from[0] + ray[0] * f - FIELD[0], from[2] + ray[2] * f - FIELD[1]) < 50) cloud += length * 0.01 }
      assert.ok(p <= 0.4 && cloud > 9, `aspect ${aspect} p ${p} aside ${aside}: field at ${c.map(Math.round)} behind ${cloud.toFixed(1)}`)
    }
  }
})

test('there are at most half as many houses as before, in the whole land and in each scene', () => {
  assert.ok(world.houses.length >= 2 && world.houses.length <= 9)
  // Before: 18 in all, and 7, 12, and 5 inside the frame of the wide textbook, experiment, and last scenes.
  for (const [p, before] of [[2, 7], [3, 12], [4, 5]]) {
    const { eye, at, lens } = restingCamera(p, 1.6)
    const seen = world.houses.filter(([x, y, z]) => { const [sx, sy, w] = onScreen([x - eye[0], y - eye[1], z - eye[2]], eye, at, lensScale(lens, 1.6), [0.22, 0]); return w > 0 && Math.abs(sx) < 1 && Math.abs(sy) < 1 })
    assert.ok(seen.length * 2 <= before, `scene ${p}: ${seen.length} of ${before}`)
  }
})

test('the lake is wide in the north and narrow in the south, with one small island in the north', () => {
  const water = (z) => { let n = 0; for (let x = -60; x < 40; x += 0.25) if (world.river[cell(x, z)] < 1.4 && inside(x, z)) n += 0.25; return n }
  const inside = (x, z) => { let odd = false; SHORE.forEach(([bx, bz], i) => { const [ax, az] = SHORE.at(i - 1); if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd }); return odd }
  const north = Math.max(...[44, 48, 52, 56, 60].map(water)), south = Math.max(...[88, 92, 96, 100].map(water))
  assert.ok(north > 2.5 * south && south > 3, `${north} ${south}`)
  const [ix, iz, size] = ISLAND, zs = SHORE.map((p) => p[1]), middle = (Math.min(...zs) + Math.max(...zs)) / 2
  assert.ok(inside(ix, iz) && iz < middle - 10)
  assert.ok(world.groundAt(ix, iz) > LAKE_LEVEL + 2)
  for (let a = 0; a < 6.28; a += 0.3) assert.ok(world.groundAt(ix + Math.cos(a) * (size + 2.6), iz + Math.sin(a) * (size + 2.6)) <= LAKE_LEVEL + 0.01, 'water all around')
  assert.ok(trees.filter((t) => Math.hypot(t[0] - ix, t[2] - iz) < size).length > 10)
})

test('trees keep off water, the trail, fields, and houses', () => {
  assert.ok(trees.length > 5000)
  for (const [x, , z] of trees) {
    if (Math.hypot(x - ISLAND[0], z - ISLAND[1]) < ISLAND[2]) continue
    const k = cell(x, z)
    assert.ok(world.river[k] > 2.5 && world.trail[k] > 1.1 && world.farmed[k] < 0.1)
  }
  for (const [x, , z] of trees) for (const h of world.houses) assert.ok(Math.hypot(x - h[0], z - h[2]) >= 2)
})

test('every species grows somewhere', () => {
  for (let i = 0; i < SPECIES.length; i++) assert.ok(trees.some((t) => t[5] === i), SPECIES[i])
})

test('the camera never passes through a tree, a rock, or the crag, even between scenes', () => {
  const { rocks, crag, sugi, chimneys } = world.sacred, { giants } = world.woods
  for (const aspect of [2.2, 1.6, 1.25, 1, 0.75, 0.46]) for (let i = 0; i <= 200; i++) {
    const eye = restingCamera(i / 50, aspect).eye
    eye[1] = Math.max(eye[1], world.groundAt(eye[0], eye[2]) + 3.2)
    // Drift and the pointer move the eye by up to 3.4.
    for (const t of trees) assert.ok(Math.hypot(t[0] - eye[0], t[2] - eye[2]) > 4.4 || t[1] + 3.4 * t[3] < eye[1] - 0.5, `tree at ${t} aspect ${aspect} p ${i / 50}`)
    for (const r of rocks) assert.ok(flat(r, eye) > 6 || r[1] + 3 < eye[1])
    for (const o of [crag, sugi, ...chimneys]) assert.ok(flat(o, eye) > 8)
    for (const g of giants) assert.ok(flat(g, eye) > 8.5 || g[1] + 7.5 * g[5] < eye[1] - 2, `old cedar at ${g} aspect ${aspect} p ${i / 50}`)
  }
})

test('the boat and the ducks stay on the lake', () => {
  for (let t = 0; t < 400; t += 3) {
    const spots = [boatPose(world.life.boat, t), ...world.life.animals.filter((a) => a.kind === 'duck').map((a) => pose(a, t))]
    for (const { x, z } of spots) assert.ok(world.river[cell(x, z)] < -0.5 && world.groundAt(x, z) <= LAKE_LEVEL + 0.01 && Math.hypot(x - ISLAND[0], z - ISLAND[1]) > ISLAND[2] + 2)
  }
})

test('land animals stay on dry, open ground', () => {
  for (const a of world.life.animals) if (a.kind !== 'duck') for (let t = 0; t < 90; t += 1.5) {
    const { x, z } = pose(a, t)
    assert.ok(world.river[cell(x, z)] > 1.5, a.kind)
    assert.ok(!trees.some((o) => Math.hypot(o[0] - x, o[2] - z) < 0.7), a.kind)
  }
})

test('the tengu, shrine, and great cedar are on the mountain and hide no lantern', () => {
  const { crag, shrine, sugi, rocks, chimneys } = world.sacred
  for (const o of [crag, shrine, sugi, ...rocks, ...chimneys]) assert.ok(Math.hypot(o[0] - MOUNTAIN[0], o[2] - MOUNTAIN[1]) < 45)
  assert.ok(crag[1] > 17 && shrine[1] > 34)
  const eye = views[0]
  for (const [x, y, z] of world.lanterns) for (const [o, r, tall] of [[crag, 1, 4.6], [shrine, 0.7, 1.6], [sugi, 0.7, 6.5], ...chimneys.map((c) => [c, c[4] * 0.3, c[5]]), ...world.woods.giants.map((g) => [g, 0.7 * g[4], 6 * g[5]])]) {
    const dx = eye[0] - x, dz = eye[2] - z, l = Math.hypot(dx, dz), t = ((o[0] - x) * dx + (o[2] - z) * dz) / l
    const side = Math.abs((o[0] - x) * dz - (o[2] - z) * dx) / l
    if (t > 0 && side < r) assert.ok(o[1] + tall < y + 0.6 + (eye[1] - y) * t / l)
  }
})

test('fairy chimneys stand on the diary mountain, clear of the trail, the crag, the shrine, and the great cedar', () => {
  const { chimneys, crag, shrine, sugi } = world.sacred
  assert.ok(chimneys.length >= 10 && chimneys.length <= 24)
  for (const c of chimneys) {
    const wide = c[4] * 0.4
    for (const [x, z] of world.trailLine) assert.ok(Math.hypot(x - c[0], z - c[2]) > wide + 0.5, `${c}`)
    for (const l of world.lanterns) assert.ok(flat(l, c) > wide + 0.4)
    for (const o of [crag, shrine, sugi]) assert.ok(flat(o, c) > wide + 2)
  }
  assert.equal(new Set(chimneys.map((c) => c[7])).size, 3)
})

test('one wolf stands on the mountain, apart from the tengu, against the sky by day and by night', () => {
  const wolves = world.life.animals.filter((a) => a.kind === 'wolf')
  assert.equal(wolves.length, 1)
  const [x, y, z] = wolves[0].from, { crag, sugi, rocks, chimneys } = world.sacred
  assert.ok(Math.hypot(x - MOUNTAIN[0], z - MOUNTAIN[1]) < 32 && y > 14)
  assert.ok([crag, sugi].every((o) => flat(o, [x, y, z]) > 7) && [...rocks, ...chimneys].every((o) => flat(o, [x, y, z]) > 1.2))
  assert.ok(trees.every((t) => flat(t, [x, y, z]) > 1.9))
  assert.deepEqual([0, 40].map((t) => pose(wolves[0], t)).map((p) => [p.x, p.z]), [[x, z], [x, z]])
  for (const eye of [views[0], views[4]]) for (let f = 0.3; f < 2; f += 0.01) {
    const X = eye[0] + (x - eye[0]) * f, Z = eye[2] + (z - eye[2]) * f
    if (Math.abs(f - 1) > 0.03 && Math.abs(X) < 158 && Math.abs(Z) < 158) assert.ok(world.groundAt(X, Z) < eye[1] + (y + 0.45 - eye[1]) * f, `f ${f}`)
  }
  for (const [lx, ly, lz] of world.lanterns) {
    const eye = views[0], t = (z - lz) / (eye[2] - lz)
    if (t > 0 && Math.abs(lx + (eye[0] - lx) * t - x) < 0.8) assert.ok(y + 1 < ly + 0.6 + (eye[1] - ly) * t)
  }
})

test('the same input gives the same landscape', () => {
  const again = buildWorld(options)
  for (const k of ['h', 'mask', 'trees']) assert.deepEqual(again[k], world[k])
  assert.deepEqual(again.patch.h, world.patch.h)
  assert.deepEqual([again.sacred, again.woods, again.life], [world.sacred, world.woods, world.life])
})

test('the pole star stays put, in view, while the other stars turn around it', () => {
  for (const [aspect, shift, top] of [[1.6, 0, 0.78], [1.78, 0, 0.78], [0.46, 0.26, 0.7]]) {
    const h = poleHeight(aspect, shift, top), { eye, at, lens } = restingCamera(4, aspect), pole = direction(NORTH, h)
    assert.ok(h > 0.25 && h <= LATITUDE)
    const [x, y] = onScreen(pole, eye, at, lensScale(lens, aspect), [aspect > 1 ? 0.22 : 0, shift])
    assert.ok(Math.abs(x) < 0.9 && y < 0.85, `${aspect}: ${x} ${y}`)
    const turned = (d, t) => { const m = skyMatrix(h, t); return [0, 1, 2].map((r) => m[r] * d[0] + m[3 + r] * d[1] + m[6 + r] * d[2]) }
    for (const t of [0, 100, 5000]) turned(pole, t).forEach((v, i) => assert.ok(Math.abs(v - [0, 1, 0][i]) < 1e-5))
    assert.ok(Math.abs(turned(MOON, 0)[0] - turned(MOON, 900)[0]) > 0.01)
  }
})

test('the moon stands far from north and its reflection falls on open water', () => {
  assert.ok(Math.atan2(MOON[0], -MOON[2]) - NORTH > 50 / 57.3)
  const { eye, at, lens } = restingCamera(4, 1.6), t = (eye[1] - LAKE_LEVEL) / MOON[1]
  const x = eye[0] + MOON[0] * t, z = eye[2] + MOON[2] * t
  assert.ok(world.river[cell(x, z)] < -0.5)
  const [sx, sy] = onScreen([MOON[0], -MOON[1], MOON[2]], eye, at, lensScale(lens, 1.6), [0.22, 0])
  assert.ok(sx < 0.95 && sy > -0.95, `${sx} ${sy}`)
})

test('meshes are whole triangles with finite values and known colors', () => {
  const { trees: kinds, chimneys, animals, ...rest } = models()
  assert.ok(kinds.near.length === SPECIES.length && kinds.far.length === SPECIES.length)
  for (const m of [...kinds.near, ...kinds.far, ...chimneys, ...Object.values(rest), ...Object.values(animals).map((a) => a.mesh)]) {
    assert.equal(m.length % 21, 0)
    for (let i = 0; i < m.length; i++) { assert.ok(Number.isFinite(m[i])); if (i % 7 === 3) assert.ok(m[i] % 32 < PALETTE.length); if (i % 7 === 6) assert.ok(Math.abs(Math.hypot(m[i - 2], m[i - 1], m[i]) - 1) < 1e-3) }
  }
})
