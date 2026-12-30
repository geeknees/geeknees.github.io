// ABOUTME: Moves the animals, the boat, and the tengu. Poses depend only on the clock, so a stopped clock keeps them still.

const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const mix = (a, b, t) => a + (b - a) * t
const turn = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t }

/** Pose as x, z, heading, head pitch, head turn, and leg swing. */
export function pose(animal, clock) {
  const { kind, from, to, period, seed } = animal
  const t = clock + seed * period, u = clock / period % 1
  const reach = Math.hypot(to[0] - from[0], to[2] - from[2])
  const glance = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 2)
  if (kind === 'duck') {
    // Drift in a slow loop with small nods.
    const a = u * Math.PI * 2 + seed * 6.28, r = Math.max(0.3, reach * 0.4)
    return { x: from[0] + Math.cos(a) * r, z: from[2] + Math.sin(a) * r * 0.7, yaw: Math.atan2(-Math.sin(a), Math.cos(a) * 0.7), pitch: 0.1 * Math.sin(t * 1.3), look: glance * 0.6, leg: 0 }
  }
  // The wolf stands on its ledge, looks into the distance, and slowly turns its head.
  if (kind === 'wolf') return { x: from[0], z: from[2], yaw: 1.3, pitch: -0.06 + 0.03 * Math.sin(t * 0.4), look: 0.55 * Math.sin(t * 0.16) * Math.sin(t * 0.07 + 1), leg: 0 }
  if (reach < 0.1) {
    // A heron waits, and now and then bends to look into the water.
    const bend = smooth(0.55, 0.62, u) * (1 - smooth(0.8, 0.88, u))
    return { x: from[0], z: from[2], yaw: seed * 6.28 + 0.25 * Math.sin(t * 0.11), pitch: bend * 1.0 + 0.05 * Math.sin(t * 0.7), look: glance * 0.7 * (1 - bend), leg: 0 }
  }
  // Rest, stroll to the other place, rest, and stroll back.
  const go = Math.atan2(to[0] - from[0], to[2] - from[2]), back = go + Math.PI, away = u >= 0.5
  const v = away ? u - 0.5 : u, walk = smooth(0.3, 0.46, v), moving = smooth(0.3, 0.33, v) * (1 - smooth(0.43, 0.46, v))
  const f = away ? 1 - walk : walk, face = smooth(0.2, 0.3, v)
  const graze = (kind === 'heron' ? 0 : smooth(0.02, 0.06, v) * (1 - smooth(0.14, 0.19, v))) * (kind === 'deer' ? 1.25 : 0.7)
  const step = kind === 'rabbit' ? 7 : 5
  return { x: mix(from[0], to[0], f), z: mix(from[2], to[2], f), yaw: away ? turn(go, back, face) : turn(back, go, face), pitch: graze, look: glance * 0.7 * (1 - moving), leg: Math.sin(t * step) * 0.45 * moving }
}

export function boatPose([x, y, z], clock) {
  return { x: x + 0.7 * Math.sin(clock * 0.05), y: y + 0.025 * Math.sin(clock * 0.9), z: z + 0.45 * Math.sin(clock * 0.037), yaw: 1.05 + 0.16 * Math.sin(clock * 0.06), pitch: 0.025 * Math.sin(clock * 0.8), look: 0.05 * Math.sin(clock * 0.63) }
}
