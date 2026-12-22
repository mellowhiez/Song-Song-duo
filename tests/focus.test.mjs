import test from 'node:test'
import assert from 'node:assert/strict'
import { chime, compose, rate } from '../src/lofi.ts'
import { restTime, displayClock, projectFocus, productive, spentText } from '../src/focus.ts'

const min = 60000
const base = {
  server: 1000,
  next: 1000 + 60 * min,
  working: false,
  mode: 'running',
  left: 25 * min,
  focus: 0,
  today: 0,
  total: 55 * min,
}
test('Only work and study kinds qualify for automatic rewards', () => {
  assert.deepEqual(Array.from({ length: 14 }, (_, k) => k).filter(productive), [0, 2])
})
test('Minutes from earlier days carry forward, with one credit per elapsed minute', () => {
  const view = projectFocus({ ...base, working: true }, 7 * min)
  assert.deepEqual(view, { remaining: 18 * min, coins: 1, progress: 2 * min, focus: 7 * min, today: 7 * min })
  assert.equal(projectFocus(base, 7 * min).today, view.today)
  assert.equal(projectFocus(base, 5 * min - 1).coins, 0)
})
test('Focus ends on time even if the page sleeps. Work can continue after that.', () => {
  const view = projectFocus(base, 52 * min)
  assert.equal(view.remaining, 0)
  assert.equal(view.focus, 25 * min)
  assert.equal(view.progress, 20 * min)
  assert.equal(projectFocus({ ...base, working: true }, 52 * min).today, 52 * min)
})
test('Paused time is excluded, scheduled activity still counts, clock changes cannot subtract time', () => {
  const paused = { ...base, mode: 'paused' }
  assert.equal(projectFocus(paused, 8 * min).remaining, 25 * min)
  assert.equal(projectFocus(paused, 8 * min).today, 0)
  assert.equal(projectFocus({ ...paused, working: true }, 8 * min).today, 8 * min)
  assert.deepEqual(projectFocus(base, -999), projectFocus(base, 0))
})
test('Wait for the server before projecting rewards across the next schedule boundary or midnight', () => {
  const view = projectFocus({ ...base, next: 1000 + 4 * min }, 7 * min)
  assert.equal(view.remaining, 18 * min)
  assert.equal(view.focus, 4 * min)
  assert.equal(view.today, 4 * min)
  assert.equal(view.coins, 0)
  assert.equal(view.progress, 59 * min)
})
test('Clock rounds seconds up until zero. Totals only show completed minutes.', () => {
  assert.equal(displayClock(1), '00:01')
  assert.equal(displayClock(-200), '00:00')
  assert.equal(displayClock(60 * min), '60:00')
  assert.equal(displayClock(180 * min), '180:00')
  assert.equal(spentText(1), 'Dưới 1 phút')
  assert.equal(spentText(90 * min + 4000), '1 giờ 30 phút')
})

test('Pomodoro rests on server time, without another 5 minutes of focus credit', () => {
  const session = { ...base, mode: 'done', pomodoro: true, breakUntil: base.server + 3 * min, left: 0 }
  assert.equal(restTime(session, 0), 3 * min)
  assert.equal(restTime(session, 2 * min), min)
  assert.equal(restTime(session, 4 * min), 0)
  assert.equal(restTime({ ...session, pomodoro: false }, 0), 0)
  assert.equal(restTime({ ...session, mode: 'paused' }, 0), 0)
  assert.equal(projectFocus(session, 4 * min).focus, 0)
  assert.equal(projectFocus(session, 4 * min).progress, 55 * min)
})
test('Lo-fi loops cleanly and each two-note bell has its own contour', () => {
  const music = compose()
  assert.ok(music.length > rate * 100)
  assert.ok(Math.abs(music[0] - music[music.length - 1]) < 0.01)
  const complete = chime(false),
    rest = chime(true)
  assert.notDeepEqual(complete, rest)
  for (const pcm of [music, complete, rest]) {
    assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
    assert.ok(pcm.some((v) => v > 0.1))
    assert.ok(Math.abs(pcm.at(-1)) < 0.01)
  }
})
