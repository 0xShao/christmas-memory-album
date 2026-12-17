import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRideDirector } from '../src/scene3d/rideDirector.ts'

function run(level, scored = true) {
  const next = createRideDirector()
  const changes = [], tricks = []
  let prev, firstRise = 0
  for (let frame = 0; frame < 464 * 24; frame++) {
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
  assert.deepEqual(changes.map(([beat]) => beat), [40, 88, 128, 176, 216, 296, 352])
  assert.ok(firstRise > .99)
  assert.deepEqual(tricks.slice(0, 4).map(([, name]) => name), ['flip','kiss','flip','wheelie'])
  assert.ok(tricks.every(([beat]) => beat < 400))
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
  for (let i = 0; i < 790; i++) {
    const beat = (194.8 + i / 60 - 56.75) * 2.5
    const p = next({ playing: true, scored: true, beat, motion: 1, tempo: 2.5, energy: .8 }, 1 / 60, true)
    assert.equal(p.ski, 1)
  }
})
