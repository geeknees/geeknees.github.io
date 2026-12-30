// ABOUTME: Camera positions for each chapter, and the lens and framing for each screen shape.
// ABOUTME: Pure functions, so placement, labels, and the pole star can share the same view.

const mix = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

// `p` is the chapter position along the page. `tall` replaces the values on portrait screens.
const CAMERA = [
  { p: 0, eye: [40, 37, 108], at: [-26, 23, -28], lens: 2.75 },
  { p: 1, eye: [-24, 29, 24], at: [-43, 25, -40], lens: 2.75 },
  { p: 1.5, eye: [12, 42, 42], at: [4, 14, -20], lens: 2.75 },
  { p: 2, eye: [72, 40, 62], at: [50, 6, 3], lens: 2.75 },
  { p: 2.5, eye: [56, 33, 88], at: [8, 4, 44], lens: 2.75 },
  { p: 3, eye: [18, 46, 128], at: [-13, 0, 60], lens: 2.75 },
  // A wider lens at night holds both the pole star and the moonlight on the lake.
  { p: 4, eye: [-15, 8, 96], at: [-24.6, 24, -41], lens: 1.9, tall: { eye: [-7.4, 13.3, 71.8], at: [-44, 26, -24], lens: 2.4 } }
]

export function sampleCamera(p, portrait = 0, K = CAMERA) {
  let i = 0
  while (i < K.length - 2 && p > K[i + 1].p) i++
  const f = clamp((p - K[i].p) / (K[i + 1].p - K[i].p)), q = [K[Math.max(0, i - 1)], K[i], K[i + 1], K[Math.min(K.length - 1, i + 2)]]
  const value = (v, k, c) => (v.tall ? mix(v[k][c], v.tall[k][c], portrait) : v[k][c])
  const cr = (k) => [0, 1, 2].map((c) => {
    const [a, b, d, e] = q.map((v) => value(v, k, c))
    return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f)
  })
  const lens = (v) => (v.tall ? mix(v.lens, v.tall.lens, portrait) : v.lens)
  return { eye: cr('eye'), at: cr('at'), lens: mix(lens(q[1]), lens(q[2]), f * f * (3 - 2 * f)) }
}

export const portraitOf = (aspect) => clamp((1.25 - aspect) / 0.8)
/** Narrow screens step back from the target. */
export const pullOf = (portrait) => 1 + portrait * 0.42

/** Resting camera for a screen shape, before drift and pointer movement. */
export function restingCamera(p, aspect, path = CAMERA) {
  const portrait = portraitOf(aspect), { eye, at, lens } = sampleCamera(p, portrait, path), pull = pullOf(portrait)
  return { eye: eye.map((v, i) => at[i] + (v - at[i]) * pull), at, lens }
}

/** Horizontal and vertical scale of the projection. */
export function lensScale(lens, aspect) {
  const x = aspect > 1.3 ? Math.min(lens / aspect, 1.9) : lens / aspect
  return [x, x * aspect]
}

// The forest was planted around this first camera. It stays the seed, so a new opening view leaves every other scene as it is.
const PLANTED = [{ p: 0, eye: [8, 36, 114], at: [-60, 23, -9], lens: 3, tall: { eye: [8, 36, 114], at: [-43, 23, -15], lens: 2.75 } }, ...CAMERA.slice(1)]
/** Camera positions on wide and narrow screens, with the distance to keep free of trees around each. */
export function cameraPath() {
  const out = []
  for (let i = 0; i <= 80; i++) for (const aspect of [1.6, 1, 0.75, 0.46]) out.push([...restingCamera(i / 20, aspect, PLANTED).eye, i > 60 && i < 78 ? 7.5 : 12])
  return out
}

/** Screen position from -1 to 1 of a direction seen by a camera. */
export function onScreen(dir, eye, at, scale, shift) {
  const z = norm(eye.map((v, i) => v - at[i])), x = norm([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
  const d = (a) => a[0] * dir[0] + a[1] * dir[1] + a[2] * dir[2], w = -d(z)
  return [d(x) / w * scale[0] + shift[0], d(y) / w * scale[1] + shift[1], w]
}
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l) }
