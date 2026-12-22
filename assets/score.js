// ABOUTME: Composes quiet ambient music in the browser. No recordings are used.
// ABOUTME: Works with live and offline audio contexts, so the output can be measured.

const STEP = 0.46
const BAR = 16
const PENTATONIC = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86]
const CHORDS = {
  D: [38, [54, 57, 64, 69]], Bm: [35, [54, 57, 62, 66]], G: [43, [54, 59, 62, 69]],
  A: [33, [52, 57, 62, 64]], Em: [40, [55, 59, 62, 66]]
}
/** One mood for each part of the day: dawn, morning, noon, evening, night. */
export const MOODS = [
  { chords: ['D', 'G', 'D', 'G'], density: 0.3, bright: 750, wind: 0.5, water: 0, birds: 0.5, crickets: 0, lift: 0 },
  { chords: ['D', 'Bm', 'G', 'A'], density: 0.5, bright: 1150, wind: 0.35, water: 0, birds: 1, crickets: 0, lift: 0 },
  { chords: ['G', 'A', 'Bm', 'D'], density: 0.62, bright: 1500, wind: 0.25, water: 0.15, birds: 0.6, crickets: 0, lift: 0 },
  { chords: ['Bm', 'G', 'D', 'A'], density: 0.42, bright: 950, wind: 0.2, water: 1, birds: 0.1, crickets: 0.25, lift: 0 },
  { chords: ['G', 'D', 'Em', 'D'], density: 0.24, bright: 560, wind: 0.2, water: 0.45, birds: 0, crickets: 1, lift: 12 }
]
const hz = (m) => 440 * 2 ** ((m - 69) / 12)

export function createScore(ctx, random = Math.random) {
  const out = ctx.createGain()
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = 0.01; limit.release.value = 0.4
  const reverb = ctx.createConvolver(), wet = ctx.createGain()
  const length = Math.floor(ctx.sampleRate * 3.6), space = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = space.getChannelData(c)
    let low = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      low += ((random() * 2 - 1) - low) * (0.55 - 0.45 * t)
      d[i] = low * (1 - t) ** 3.2 * Math.min(1, i / 300)
    }
  }
  reverb.buffer = space
  wet.gain.value = 0.85
  reverb.connect(wet).connect(limit)
  limit.connect(out)

  function envelope(t, attack, peak, decay) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    return g
  }
  function tone(type, frequency, t, stop, to) {
    const o = ctx.createOscillator()
    o.type = type; o.frequency.value = frequency
    o.connect(to); o.start(t); o.stop(stop)
    return o
  }
  function place(node, pan, send, dry = 1) {
    const p = ctx.createStereoPanner(), s = ctx.createGain(), d = ctx.createGain()
    p.pan.value = pan; s.gain.value = send; d.gain.value = dry
    node.connect(p); p.connect(d).connect(limit); p.connect(s).connect(reverb)
  }

  function pluck(note, t, level) {
    const f = hz(note), body = envelope(t, 0.006, level, 2.1), shine = envelope(t, 0.004, level * 0.24, 0.7), tap = envelope(t, 0.002, level * 0.1, 0.07)
    tone('sine', f, t, t + 2.2, body); tone('sine', f * 2.001, t, t + 0.8, shine); tone('triangle', f * 5.4, t, t + 0.1, tap)
    const sum = ctx.createGain()
    body.connect(sum); shine.connect(sum); tap.connect(sum)
    place(sum, Math.max(-0.5, Math.min(0.5, (note - 73) / 24)), 0.5)
  }
  function pad(notes, t, bright) {
    const span = BAR * STEP, g = ctx.createGain(), f = ctx.createBiquadFilter()
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 2.4); g.gain.setValueAtTime(0.03, t + span - 0.6); g.gain.linearRampToValueAtTime(0, t + span + 3)
    f.type = 'lowpass'; f.Q.value = 0.3
    f.frequency.setValueAtTime(bright * 0.7, t); f.frequency.linearRampToValueAtTime(bright, t + span * 0.5); f.frequency.linearRampToValueAtTime(bright * 0.7, t + span + 3)
    for (const n of notes) for (const cents of [-6, 5]) tone('sawtooth', hz(n), t, t + span + 3.1, f).detune.value = cents
    f.connect(g); place(g, 0, 0.6, 0.8)
  }
  function bass(note, t) {
    const g = envelope(t, 0.12, 0.13, BAR * STEP * 0.95)
    tone('sine', hz(note), t, t + BAR * STEP * 1.05, g); tone('sine', hz(note + 12), t, t + BAR * STEP * 1.05, g)
    place(g, 0, 0.08, 0.8)
  }
  function bird(t) {
    const base = 2500 + random() * 1500, count = 2 + Math.floor(random() * 4), pan = random() * 1.6 - 0.8
    for (let i = 0; i < count; i++) {
      const at = t + i * (0.11 + random() * 0.05), g = envelope(at, 0.015, 0.011, 0.08), o = tone('sine', base, at, at + 0.12, g)
      o.frequency.setValueAtTime(base * (1 + random() * 0.2), at); o.frequency.exponentialRampToValueAtTime(base * (0.8 + random() * 0.5), at + 0.09)
      place(g, pan, 0.6, 0.5)
    }
  }
  function cricket(t) {
    const pan = random() * 1.4 - 0.7, f = 4100 + random() * 300
    for (let i = 0; i < 4; i++) { const g = envelope(t + i * 0.055, 0.008, 0.006, 0.035); tone('sine', f, t + i * 0.055, t + i * 0.055 + 0.06, g); place(g, pan, 0.25, 0.8) }
  }

  const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1 }
  function bed(frequency, q, swing, rate) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain()
    n.buffer = noise; n.loop = true
    f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = q
    lfo.frequency.value = rate; depth.gain.value = swing; lfo.connect(depth).connect(f.frequency)
    g.gain.value = 0
    n.connect(f).connect(g).connect(limit); n.start(); lfo.start()
    return g.gain
  }
  const wind = bed(380, 0.6, 170, 0.07), water = bed(1250, 0.5, 260, 0.19)

  let step = 0, next = ctx.currentTime + 0.1, motif = []
  function compose(density) {
    // A short phrase that repeats with small changes, so the melody has something to remember.
    let at = 3 + Math.floor(random() * 4)
    motif = Array.from({ length: BAR }, (_, i) => {
      const weight = i % 8 === 0 ? 1.5 : i % 4 === 0 ? 1.15 : i % 2 === 0 ? 0.85 : 0.35
      at = Math.max(0, Math.min(PENTATONIC.length - 1, at + Math.round((random() - 0.5) * 3.4)))
      return random() < density * weight ? at : null
    })
  }
  return {
    out,
    /** Schedules everything that starts before `until`. */
    fill(until, moodIndex) {
      const mood = MOODS[moodIndex]
      wind.setTargetAtTime(mood.wind * 0.034, ctx.currentTime, 2)
      water.setTargetAtTime(mood.water * 0.02, ctx.currentTime, 2)
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05
      for (; next < until; next += STEP, step++) {
        const i = step % BAR, bar = Math.floor(step / BAR)
        const [root, notes] = CHORDS[mood.chords[bar % 4]]
        if (i === 0) {
          pad(notes, next, mood.bright); bass(root, next)
          if (bar % 4 === 0) compose(mood.density)
        }
        let n = motif[i]
        if (n !== null && random() > 0.14) {
          if (bar % 2 === 1 && random() < 0.3) n = Math.max(0, Math.min(PENTATONIC.length - 1, n + (random() < 0.5 ? -1 : 1)))
          let note = PENTATONIC[n]
          if (i % 8 === 0) { const c = notes.flatMap((v) => [v + 12, v + 24]).sort((a, b) => Math.abs(a - note) - Math.abs(b - note)); note = c[0] }
          pluck(note + (note < 76 ? mood.lift : 0), next + random() * 0.018, (i % 4 === 0 ? 0.12 : 0.085) * (0.85 + random() * 0.3))
        }
        if (random() < mood.birds * 0.07) bird(next + random() * STEP)
        if (i % 4 === 0 && random() < mood.crickets * 0.7) cricket(next + random() * STEP)
      }
    }
  }
}
