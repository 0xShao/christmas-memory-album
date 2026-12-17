import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRideDirector } from '../src/scene3d/rideDirector.ts'
import { show } from '../src/show.ts'

function run(level, scored = true) {
  const next = createRideDirector()
  const changes = [], tricks = []
  let prev, firstRise = 0
  const duration = scored ? (show.end - show.beat) * show.bpm / 60 : 464
  for (let frame = 0; frame < duration * 24; frame++) {
    const beat = frame / 24
    const flight = { beat, motion: 1, playing: true, tempo: 2.5, scored, energy: level(beat) }
    const p = next(flight, 1 / 60, true)
    assert.ok(Math.abs(p.ski + p.bike + p.chute - 1) < 1e-6)
    if (prev) {
      if (p.mode !== prev.mode) changes.push([beat, p.mode])
      if (p.trick && !prev.trick) tricks.push([beat, p.trick])
      for (const k of ['bike', 'chute', 'ski']) assert.ok(Math.abs(p[k]-prev[k]) < .022)
      assert.ok(Math.abs(p.height - prev.height) < .001)
    }
    if (beat < 7) firstRise = Math.max(firstRise, p.jump)
    prev = { ...p }
  }
  return { changes, tricks, firstRise }
}
test('the fast vocal section keeps a steady rider through each bar-aligned change', () => {
  const { changes, tricks, firstRise } = run(() => .7)
  assert.deepEqual(changes, [[40, 'bike'], [88, 'chute'], [148, 'ski']])
  assert.ok(firstRise > .99)
  assert.deepEqual(tricks.filter(([, name]) => name === 'kiss'), [[103, 'kiss']])
  assert.ok(tricks.some(([, name]) => name === 'wheelie'))
  assert.ok(tricks.every(([beat]) => beat < 197))
})
test('untimed music leaves a full cycle between kisses', () => {
  const kisses = run(() => .7, false).tricks.filter(([, name]) => name === 'kiss')
  assert.ok(kisses.length >= 2)
  for (let i = 1; i < kisses.length; i++) assert.ok(kisses[i][0] - kisses[i - 1][0] >= 119)
})
test('quiet passages skip cues and wait for a strong bar, including untimed music', () => {
  for (const scored of [true, false]) {
    const {changes, tricks} = run(() => .09, scored)
    assert.deepEqual(changes, [])
    assert.deepEqual(tricks, [])
    const held = run(t => t > 35 && t < 49 ? .06 : .72, scored)
    assert.equal(held.changes[0][0], 52)
  }
})
test('pausing in mid-air finishes the trick without changing equipment', () => {
  const next = createRideDirector()
  const track = { playing:true, energy:.8, scored:true, motion:1, tempo:2.5 }
  let p
  for(let frame=0;frame<80;frame++) p=next({...track,beat:frame/24},1/60,true)
  assert.ok(p.jump > .9)
  for(let frame=0;frame<120;frame++) p=next({...track,playing:false,beat:79/24},1/60,true)
  assert.equal(p.trick,'')
  assert.equal(p.jump,0)
  assert.equal(p.ski,1)
})

test('jumping straight to the ending keeps the skier on screen without a brief motorcycle swap', () => {
  const next = createRideDirector()
  for (let i = 0; i < (show.end - show.preview) * 60; i++) {
    const beat = (show.preview + i / 60 - show.beat) * show.bpm / 60
    const p = next({ playing: true, scored: true, beat, motion: 1, tempo: 2.5, energy: .8 }, 1 / 60, true)
    assert.equal(p.ski, 1)
  }
})
