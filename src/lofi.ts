// Original loop for Song song. Reuse short synthesized notes so starting the
// track doesn't require a network request or a continuously running sequencer.
export const rate = 22050
const tau = Math.PI * 2
export function compose() {
  const quarter = 18000 // ~73.5 bpm
  const bars = 32
  const samples = new Float32Array(quarter * 4 * bars)
  const cache = new Map<string, Float32Array>()
  let seed = 9156
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  function sample(instrument: string, key: number) {
    const id = instrument + key
    let data = cache.get(id)
    if (data) return data
    const length = (
      { keys: 3.35, bass: 1.5, lead: 1.85, kick: 0.35, rim: 0.24, hat: 0.12 } as Record<string, number>
    )[instrument]
    data = new Float32Array(Math.round(rate * length))
    const pitch = 440 * 2 ** ((key - 69) / 12)
    let prev = 0,
      brush = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        s = tau * pitch * t + 0.024 * Math.sin(tau * 2.85 * t)
      const attack = Math.min(1, i / 145)
      const fade = Math.min(1, (data.length - i) / 650)
      let a = 0
      if (instrument === 'keys') {
        const tine = Math.sin(2.006 * s) * Math.exp(-6 * t)
        a =
          attack *
          Math.exp(-1.12 * t) *
          (0.74 * Math.sin(s + 0.63 * tine) +
            0.22 * Math.sin(0.997 * s) +
            0.17 * Math.sin(2 * s) +
            0.06 * Math.sin(3 * s))
      } else if (instrument === 'lead') {
        a =
          attack *
          Math.exp(-2.25 * t) *
          (Math.sin(s + 0.85 * Math.exp(-4 * t) * Math.sin(s * 3)) + 0.22 * Math.sin(s * 1.003))
      } else if (instrument === 'bass') {
        a = attack * Math.exp(-1.9 * t) * (Math.sin(s) + 0.32 * Math.sin(2 * s) + 0.09 * Math.sin(3 * s))
      } else if (instrument === 'kick') {
        a = Math.sin(tau * (51 * t + 1.7 * (1 - Math.exp(-44 * t)))) * Math.exp(-11 * t)
      } else {
        const r = noise()
        brush = 0.71 * brush + 0.29 * r
        a =
          instrument === 'hat'
            ? (r - prev) * Math.exp(-49 * t) * 0.52
            : (brush * 1.75 + 0.32 * Math.sin(tau * 186 * t) * Math.exp(-16 * t)) *
              Math.exp(-17 * t) *
              Math.min(1, i / 36)
        prev = r
      }
      data[i] = a * fade
    }
    cache.set(id, data)
    return data
  }
  function play(at: number, kind: string, key: number, level: number) {
    const src = sample(kind, key)
    const start = Math.round(at * quarter)
    for (let i = 0; i < src.length; i++) samples[(start + i) % samples.length] += src[i] * level
  }
  // Dmaj9, C#m7, F#m9, A13 and a second ending back to the tonic.
  const chords = [
    [38, 54, 57, 61, 64],
    [37, 52, 56, 59, 64],
    [30, 52, 56, 57, 61],
    [33, 49, 55, 59, 66],
    [38, 54, 57, 61, 64],
    [37, 52, 56, 59, 64],
    [35, 50, 54, 57, 61],
    [28, 50, 54, 56, 61],
  ]
  const motif = [
    [0, 1.55, 73],
    [0, 2.55, 71],
    [0, 3, 69],
    [1, 0.55, 68],
    [1, 2, 64],
    [2, 1, 66],
    [2, 2.55, 69],
    [2, 3.55, 73],
    [3, 1, 71],
    [3, 2.55, 66],
    [4, 0.55, 64],
    [4, 1, 69],
    [4, 2.55, 73],
    [4, 3, 76],
    [5, 1, 71],
    [5, 2, 68],
    [6, 0.55, 66],
    [6, 2.55, 64],
    [7, 0.55, 61],
  ]
  for (let bar = 0; bar < bars; bar++) {
    const base = bar * 4,
      [root, ...notes] = chords[bar % 8]
    const soft = bar >= 16 && bar <= 19
    notes.forEach((k, i) => {
      play(base + i * 0.024, 'keys', k, 0.118 - i * 0.008)
      if (bar % 4 !== 3) play(base + 2.55 + i * 0.018, 'keys', k, i < 2 ? 0.045 : 0.065)
    })
    play(base, 'bass', root, 0.21)
    play(base + (bar % 2 ? 2.55 : 2), 'bass', root, 0.135)
    if (bar % 2) play(base + 3.55, 'bass', root + 7, 0.09)
    if (!soft) {
      play(base, 'kick', 0, 0.37)
      play(base + (bar % 2 ? 2.55 : 1.55), 'kick', 0, 0.23)
      if (bar % 4 === 0) play(base + 2.79, 'kick', 0, 0.17)
      for (const beat of [1.035, 3.035]) play(base + beat, 'rim', 0, 0.19)
      for (let i = 0; i < 8; i++)
        play(base + i * 0.5 + (i % 2 ? 0.06 : 0.008), 'hat', 0, (i % 2 ? 0.041 : 0.069) + noise() * 0.009)
    }
    for (const [b, beat, note] of motif) {
      if (bar % 8 !== b || bar < 4 || (bar >= 16 && bar < 20)) continue
      const k = bar >= 24 && b === 4 ? note - 12 : note
      play(base + beat + 0.034, 'lead', k, 0.088)
      play(base + beat + 0.79, 'lead', k, 0.023)
      play(base + beat + 1.54, 'lead', k, 0.009)
    }
  }
  let filtered = 0
  for (let i = 0; i < samples.length; i++) {
    filtered += 0.59 * (samples[i] + noise() * 0.003 - filtered)
    samples[i] = (filtered / (0.82 + Math.abs(filtered))) * Math.min(1, i / 80, (samples.length - i) / 80)
  }
  return samples
}

// A bright two-note glass bell. The break ends with a shorter descending cue.
export function chime(rest: boolean) {
  const data = new Float32Array(rate * 3)
  const pitches = rest ? [783.99, 587.33] : [659.25, 987.77]
  pitches.forEach((hz, index) => {
    const start = Math.floor(index * rate * 0.28)
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / rate,
        a = t * tau * hz
      const pulse =
        Math.min(1, t * 250) * Math.exp(-t * (rest ? 3.5 : 2.3)) * Math.min(1, (data.length - i) / 900)
      data[i] +=
        pulse *
        (0.32 * Math.sin(a) + 0.09 * Math.sin(2.006 * a) + 0.045 * Math.sin(3.02 * a) * Math.exp(-4 * t))
    }
  })
  return data
}
