import { useEffect, useRef, useState } from 'react'
import { breakMs, restTime, type Wallet } from './focus.ts'
import { chime, rate } from './lofi.ts'

type Settings = { music: boolean; bell: boolean; volume: number }
const defaults: Settings = { music: false, bell: true, volume: 42 }
function loadPrefs(key: string) {
  try {
    const s = JSON.parse(localStorage.getItem(key) || '{}')
    return {
      music: s.music === true,
      bell: s.bell !== false,
      volume: Number.isFinite(s.volume) ? Math.max(1, Math.min(100, s.volume)) : defaults.volume,
    }
  } catch {
    return defaults
  }
}
function makeSound(ctx: AudioContext, ready: () => void, failed: () => void) {
  const bus = ctx.createGain()
  bus.gain.value = 0
  bus.connect(ctx.destination)
  const cache = new Map<string, AudioBuffer>()
  let worker: Worker | undefined
  function prepare() {
    if (worker) return
    worker = new Worker(new URL('./beat.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<Float32Array>) => {
      worker?.terminate()
      worker = undefined
      const buf = ctx.createBuffer(1, e.data.length, rate)
      buf.getChannelData(0).set(e.data)
      cache.set('lofi', buf)
      ready()
    }
    worker.onerror = () => {
      worker?.terminate()
      worker = undefined
      failed()
    }
  }
  function source(key: string) {
    let b = cache.get(key)
    if (!b) {
      const data = chime(key === 'rest')
      b = ctx.createBuffer(1, data.length, rate)
      b.getChannelData(0).set(data)
      cache.set(key, b)
    }
    const s = ctx.createBufferSource()
    s.buffer = b
    return s
  }
  let track: AudioBufferSourceNode | undefined
  let start = 0,
    offset = 0
  const alarms = new Map<string, { node: AudioBufferSourceNode; at: number }>()
  function ring(type: 'focus' | 'rest', at: number) {
    const s = source(type)
    s.connect(ctx.destination)
    s.start(at)
    return s
  }
  function update(w: Wallet | undefined, elapsed: number, prefs: Settings, preview: boolean) {
    const pending = new Map<string, number>()
    const left = w?.mode === 'running' ? Math.max(0, (w.left - elapsed) / 1000) : 0
    if (w && prefs.bell) {
      if (w.mode === 'running') {
        pending.set('focus' + w.rev, left)
        if (w.pomodoro) pending.set('rest' + (w.rev + 1), left + breakMs / 1000)
      } else if (w.mode === 'done' && w.breakUntil && w.breakUntil > w.server) {
        pending.set('rest' + w.rev, Math.max(0, (w.breakUntil - w.server - elapsed) / 1000))
      }
    }
    // One cue per server revision. Keep already-fired entries until the next
    // transition so refreshes or closing the sheet never retrigger the chime.
    for (const [key, { node, at }] of alarms) {
      const delay = pending.get(key)
      if (delay !== undefined && (at <= ctx.currentTime || Math.abs(ctx.currentTime + delay - at) < 0.45)) {
        pending.delete(key)
        continue
      }
      const justFinished =
        w?.mode === 'done' &&
        prefs.bell &&
        (key === 'focus' + (w.rev - 1) ||
          (key === 'rest' + w.rev && !!w.breakUntil && w.server >= w.breakUntil))
      if (at > ctx.currentTime) {
        node.stop()
        if (justFinished) ring(key.startsWith('rest') ? 'rest' : 'focus', ctx.currentTime)
      }
      alarms.delete(key)
    }
    for (const [key, delay] of pending) {
      const at = ctx.currentTime + delay
      alarms.set(key, { node: ring(key.startsWith('rest') ? 'rest' : 'focus', at), at })
    }
    const play = prefs.music && (left > 0 || (preview && w?.mode === 'idle'))
    if (play && !cache.has('lofi')) {
      prepare()
      return
    }
    if (play && !track) {
      track = source('lofi')
      track.loop = true
      track.connect(bus)
      start = ctx.currentTime
      track.start(start, offset)
    }
    const now = ctx.currentTime
    bus.gain.cancelScheduledValues(now)
    bus.gain.setTargetAtTime(play ? prefs.volume * 0.009 : 0, now, 0.042)
    if (play && left > 0) bus.gain.setTargetAtTime(0, now + Math.max(0, left - 0.42), 0.1)
    if (!play && track) {
      offset = (offset + now - start) % track.buffer!.duration
      track.stop(now + 0.18)
      track = undefined
    }
  }
  return {
    ctx,
    update,
    preview: () => ring('focus', ctx.currentTime),
    close: () => {
      worker?.terminate()
      void ctx.close().catch(() => {})
    },
  }
}
export function useFocusSound(scope: string, w: Wallet | undefined, received: number, visible: boolean) {
  const key = 'ss:focus-audio:' + scope
  const [prefs, set] = useState<Settings>(() => loadPrefs(key))
  const player = useRef<ReturnType<typeof makeSound> | null>(null)
  const [preview, setPreview] = useState(false)
  const [ready, prepared] = useState(false)
  const [status, check] = useState('closed')
  const [error, fail] = useState(false)
  const unlock = (test = false) => {
    try {
      if (!player.current) {
        const ctx = new AudioContext()
        player.current = makeSound(
          ctx,
          () => prepared(true),
          () => fail(true),
        )
        ctx.onstatechange = () => check(ctx.state)
      }
      const p = player.current
      const ctx = p.ctx
      check(ctx.state)
      if (ctx.state !== 'running')
        void ctx
          .resume()
          .then(() => check(ctx.state))
          .catch(() => fail(true))
      fail(false)
      if (test) p.preview()
    } catch {
      fail(true)
    }
  }
  useEffect(() => {
    return () => {
      const p = player.current
      if (p) {
        p.ctx.onstatechange = null
        p.close()
        player.current = null
      }
    }
  }, [])
  useEffect(() => {
    if (!visible || w?.mode !== 'idle') setPreview(false)
  }, [visible, w?.mode])
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(prefs))
    } catch {
      /* preferences are optional */
    }
  }, [prefs, key])
  useEffect(() => {
    try {
      player.current?.update(w, Math.max(0, Date.now() - received), prefs, preview && visible)
    } catch {
      fail(true)
    }
  }, [prefs, w, received, preview, visible, status, ready])
  const stopped = status !== 'running'
  return {
    ...prefs,
    unlock,
    error,
    blocked:
      stopped &&
      (prefs.music || prefs.bell) &&
      (w?.mode === 'running' || (w && restTime(w, Date.now() - received) > 0) || preview),
    playing: prefs.music && ready && !stopped && (w?.mode === 'running' || preview),
    toggleBell: () => {
      if (!prefs.bell) unlock(true)
      set({ ...prefs, bell: !prefs.bell })
    },
    toggleMusic: () => {
      if (!prefs.music) unlock()
      setPreview(!prefs.music && w?.mode === 'idle')
      set({ ...prefs, music: !prefs.music })
    },
    volumeTo: (volume: number) => {
      if (w?.mode === 'idle') setPreview(true)
      unlock()
      set({ ...prefs, volume })
    },
  }
}
