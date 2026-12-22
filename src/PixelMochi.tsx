import { useEffect, useRef } from 'react'
import sunrise from './sunrise.webp'

type Pose = 'idle' | 'running' | 'paused' | 'rest' | 'done'
const ink = '#542d43',
  cream = '#fff2cf',
  gold = '#ffb256',
  peach = '#f68a49',
  stripe = '#d66838',
  plum = '#563769',
  lilac = '#ad90fa',
  pink = '#ff8483',
  snow = '#fffbe5'
const W = 240,
  H = 120
// Everything in front of the window is drawn on an integer grid. Moving parts
// have their own frame sequences, so the silhouette stays crisp at small sizes.
function frame(c: CanvasRenderingContext2D, pose: Pose, music: boolean, n: number) {
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    for (let i = -ry; i <= ry; i++) {
      const d = Math.round(rx * Math.sqrt(1 - (i / (ry + 0.25)) ** 2))
      rect(x - d, y + i, 2 * d + 1, 1, color)
    }
  }
  const line = (x: number, y: number, u: number, v: number, col: string, w = 1) => {
    const count = Math.max(Math.abs(u - x), Math.abs(v - y), 1)
    for (let i = 0; i <= count; i++)
      rect(Math.round(x + ((u - x) * i) / count), Math.round(y + ((v - y) * i) / count), w, w, col)
  }
  const poly = (color: string, ...p: number[]) => {
    const ys = p.filter((_, i) => i % 2)
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const hits: number[] = []
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length
        const a = p[i + 1],
          b = p[j + 1]
        if ((a <= y && b > y) || (b <= y && a > y))
          hits.push(Math.round(p[i] + ((y - a) * (p[j] - p[i])) / (b - a)))
      }
      hits.sort((a, b) => a - b)
      for (let i = 0; i < hits.length; i += 2) rect(hits[i], y, hits[i + 1] - hits[i], 1, color)
    }
  }
  const star = (x: number, y: number, s: number) => {
    rect(x - s, y, 2 * s + 1, 1, '#fff6bf')
    rect(x, y - s, 1, 2 * s + 1, snow)
  }
  const heart = (x: number, y: number, col: string) => {
    rect(x + 1, y, 2, 1, col)
    rect(x + 4, y, 2, 1, col)
    rect(x, y + 1, 7, 2, col)
    rect(x + 1, y + 3, 5, 1, col)
    rect(x + 2, y + 4, 3, 1, col)
    rect(x + 3, y + 5, 1, 1, col)
  }
  const typing = pose === 'running' && n % 65 < 53
  const nap = pose === 'rest' || pose === 'paused'
  const joy = pose === 'done'
  const blink = nap || n % 54 < 2 || n % 89 === 0
  c.clearRect(0, 0, W, H)
  for (let i = 0; i < 10; i++) {
    const k = (i * 26 + n) % 118
    if (k < 32)
      star(17 + ((i * 41) % 204), 11 + ((i * 33) % 68), k < 9 || k >= 23 ? 0 : k < 14 || k > 18 ? 1 : 2)
  }
  for (let i = 0; i < 5; i++) {
    const a = (n + 29 * i) % 148
    const x = 32 + ((i * 41) % 151) + Math.round(8 * Math.sin(a / 16 + i)) + Math.floor(a / 7)
    const y = 9 + Math.floor(a * 0.58)
    rect(x, y, 2 + ((i + a) % 3), 1, '#ffe6d5')
    rect(x + 1, y + 1, 2, 1, '#ffadb9')
  }
  oval(129, 103, 83, 6, '#b3596266')
  // Clip to the back edge of the desk so the wood grain stays visible.
  c.save()
  c.beginPath()
  c.rect(0, 0, W, 98)
  c.clip()
  // Articulated striped tail, curled behind the desk.
  const tail: [number, number][] = []
  for (let t = 0; t < 26; t++) {
    tail.push([
      Math.round(155 + 31 * Math.sin(t * 0.085) + ((nap ? 1 : 5) * Math.sin(n * 0.16 + t * 0.13) * t) / 25),
      Math.round(96 - 34 * (t / 25) ** 2 + (3 * Math.sin(n * 0.18) * t) / 25),
    ])
  }
  tail.forEach(([x, y]) => oval(x, y, 7, 7, ink))
  tail.forEach(([x, y], j) => oval(x, y, 5, 5, j === 25 ? cream : j % 7 < 3 ? stripe : gold))
  // Rounded tummy, collar, bell.
  const breathe = nap ? 2 : Math.round(Math.sin(n * 0.16))
  oval(136, 86, 29, 22, ink)
  oval(136, 86, 27, 20, peach)
  oval(136, 84, 25, 20, gold)
  oval(132, 90, 17, 15, cream)
  c.restore()
  rect(109, 98, 68, 1, ink)
  oval(134, 75, 20, 7, ink)
  oval(134, 75, 18, 5, '#ff6661')
  oval(131, 82, 5, 5, ink)
  oval(131, 82, 3, 3, '#ffd44c')
  rect(129, 80, 2, 1, snow)
  rect(131, 83, 1, 3, ink)
  c.save()
  const bob = breathe + (typing ? Math.floor(n / 3) % 2 : 0)
  c.translate(136 + (typing ? -2 : 0), bob + (nap ? 7 : joy ? -2 : 0))
  // Arched over-ear headphones and tabby ears.
  c.save()
  c.beginPath()
  c.rect(-40, 0, 80, 53)
  c.clip()
  oval(0, 47, 37, 36, plum)
  oval(0, 47, 35, 34, lilac)
  oval(0, 48, 33, 32, '#7650ac')
  c.restore()
  for (const d of [-1, 1]) {
    c.save()
    c.scale(d, 1)
    poly(ink, 8, 32, 22, 17, 27, 14, 31, 14, 34, 20, 35, 48, 25, 56)
    poly(gold, 10, 34, 23, 19, 27, 16, 30, 16, 32, 21, 33, 46, 24, 52)
    poly('#ffd982', 10, 33, 25, 18, 29, 16, 26, 21, 12, 36)
    poly('#bc584d', 16, 34, 27, 22, 29, 22, 30, 39)
    poly('#ff9890', 18, 35, 27, 25, 29, 37)
    c.restore()
  }
  oval(0, 50, 36, 28, ink)
  oval(0, 49, 34, 26, peach)
  oval(0, 47, 33, 23, gold)
  oval(-5, 42, 26, 17, '#ffbd62')
  for (const d of [-1, 1]) {
    c.save()
    c.scale(d, 1)
    poly(stripe, 6, 24, 12, 25, 9, 32, 7, 33, 6, 32)
    line(27, 45, 33, 43, stripe, 2)
    line(27, 49, 33, 50, stripe, 2)
    c.restore()
  }
  rect(-2, 24, 4, 9, stripe)
  rect(-1, 33, 2, 2, stripe)
  line(-24, 33, -17, 29, '#ffdc88', 2)
  oval(-1, 63, 23, 11, cream)
  oval(-3, 60, 13, 8, cream)
  for (const d of [-1, 1]) {
    const x = d * 13 - 3
    oval(d * 21 - 2, 57, 6, 3, pink)
    rect(d * 21 - 5, 56, 3, 1, '#ffc1a5')
    if (joy) {
      line(x - 4, 51, x - 1, 48, ink, 2)
      line(x, 48, x + 3, 51, ink, 2)
    } else if (blink) {
      rect(x - 4, 51, 8, 2, ink)
      rect(x - 5, 50, 2, 2, ink)
      rect(x + 3, 50, 2, 2, ink)
    } else {
      oval(x, 49, 4, 5, ink)
      rect(x - 2, 46, 3, 3, snow)
      rect(x + 1, 51, 2, 2, '#dc8456')
    }
    c.save()
    c.scale(d, 1)
    line(28, 57, 37, 55, ink)
    line(28, 60, 36, 62, ink)
    c.restore()
  }
  rect(-5, 55, 5, 2, ink)
  rect(-4, 57, 3, 1, ink)
  line(-3, 58, -6, 61, ink)
  line(-6, 61, -9, 59, ink)
  line(-3, 58, 0, 61, ink)
  line(0, 61, 3, 59, ink)
  if (joy) {
    rect(-6, 62, 7, 3, ink)
    rect(-5, 63, 5, 2, pink)
  }
  for (const d of [-1, 1]) {
    c.save()
    c.scale(d, 1)
    oval(35, 49, 8, 12, ink)
    oval(35, 49, 6, 10, '#7851a4')
    oval(37, 48, 5, 9, plum)
    oval(37, 48, 4, 7, lilac)
    rect(36, 42, 3, 2, '#f3deff')
    rect(39, 47, 1, 4, '#7957bf')
    c.restore()
  }
  c.restore()
  if (nap) {
    for (let i = 0; i < 2; i++) {
      const t = (n + 16 * i) % 33
      const x = 176 + Math.floor(t / 3),
        y = 37 - Math.floor(t * 0.68)
      rect(x, y, 5, 1, snow)
      line(x + 4, y, x, y + 4, snow)
      rect(x, y + 4, 5, 1, snow)
    }
  } else if (joy) {
    for (let i = 0; i < 3; i++)
      heart([80, 174, 185][i], 30 + Math.round(4 * Math.sin(n / 6 + i * 2)) - i * 4, '#d34068')
  } else if (music) {
    for (let i = 0; i < 3; i++) {
      const t = (n + 14 * i) % 42,
        x = (i === 0 ? 81 : 177) + Math.round(Math.sin(t / 8) * 4),
        y = 48 - Math.floor(t * 0.85)
      const col = i % 2 ? plum : '#894488'
      oval(x, y, 2, 1, col)
      rect(x + 2, y - 7, 1, 8, col)
      rect(x + 3, y - 7, 3, 2, col)
    }
  }
  // Keyboard, typing paws and screen with paw-print decal.
  oval(105, 108, 60, 4, '#ae5c62')
  rect(86, 100, 70, 9, ink)
  rect(86, 101, 68, 6, '#9c80ca')
  rect(88, 101, 65, 2, '#e3d7fe')
  for (let i = 0; i < 10; i++) rect(94 + 6 * i, 102, 4, 1, plum)
  for (let i = 0; i < 2; i++) {
    const x = 111 + 29 * i,
      y = 96 - (typing ? [0, 2, 4, 2, 0, 0, 0, 0][(n + i * 4) % 8] : 0)
    oval(x, y, 11, 7, ink)
    oval(x, y, 9, 5, cream)
    rect(x + 1, y + 2, 1, 3, '#c88760')
    rect(x - 4, y + 2, 1, 3, '#c88760')
  }
  poly(ink, 50, 69, 52, 67, 107, 67, 111, 70, 120, 109, 60, 109)
  poly('#9471be', 52, 70, 54, 69, 107, 69, 109, 71, 117, 107, 62, 107)
  poly('#ddc8ff', 53, 70, 106, 70, 115, 104, 62, 104)
  poly('#c5abe9', 96, 70, 107, 70, 115, 104, 78, 104)
  line(55, 71, 105, 71, snow)
  oval(84, 91, 5, 3, snow)
  oval(84, 89, 3, 3, snow)
  for (const [x, y] of [
    [77, 86],
    [81, 82],
    [86, 82],
    [90, 86],
  ])
    oval(x, y, 1, 2, snow)
  star(65, 79, 2)
  // Tea and a small plate with rising steam.
  oval(201, 105, 16, 3, '#a46069')
  oval(201, 103, 15, 3, cream)
  oval(211, 93, 6, 6, ink)
  oval(211, 93, 4, 4, '#ffcb99')
  oval(211, 93, 2, 2, '#e28a73')
  oval(200, 98, 10, 6, ink)
  rect(190, 85, 21, 14, ink)
  rect(192, 86, 17, 14, '#ffbf90')
  oval(200, 98, 8, 4, '#ffbf90')
  rect(192, 86, 14, 13, cream)
  oval(200, 85, 10, 3, ink)
  oval(200, 85, 8, 2, snow)
  oval(200, 86, 7, 1, '#985056')
  heart(196, 91, '#f47168')
  for (let i = 0; i < 14; i++)
    rect(199 + Math.round(Math.sin(i * 0.51 - n * 0.27) * 2), 79 - i, i < 6 ? 2 : 1, 1, '#fffedcce')
}
export function PixelMochi({ pose, music }: { pose: Pose; music: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let timer = 0,
      n = 21
    const run = () => {
      clearInterval(timer)
      if (document.hidden) return
      const draw = () => frame(context, pose, music, n++)
      draw()
      if (!reduce.matches && pose !== 'paused') timer = window.setInterval(draw, 1000 / 12)
    }
    run()
    document.addEventListener('visibilitychange', run)
    reduce.addEventListener('change', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
      reduce.removeEventListener('change', run)
    }
  }, [pose, music])
  return (
    <div aria-hidden="true" className="pixelStudio" style={{ backgroundImage: 'url(' + sunrise + ')' }}>
      <canvas width={W} height={H} ref={canvas} />
    </div>
  )
}
