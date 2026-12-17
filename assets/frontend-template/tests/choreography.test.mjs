import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { createChoreography, flyPhoto } from '../src/scene3d/choreography.ts'
import { show } from '../src/show.ts'

const view = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1.78)
const track = (seconds, level = .7) => ({ seconds, bpm: 150, beatStart: 56.75, bass: level, melody: level })

test('the song visits each formation and the title lines land on hearts', () => {
  const director = createChoreography()
  const shapes = new Set()
  const point = new Vector3()
  for (let frame = 0; frame < (show.end - show.start) * 30; frame++) {
    const seconds = show.start + frame / 30
    const flight = director.update(track(seconds), frame * 1000 / 30, 1 / 30, true, false)
    director.place(view, .5)
    shapes.add(flight.shape)
    for (let i = 0; i < 32; i++) {
      flyPhoto(point.set(0, 0, 0), i, flight)
      assert.ok(point.length() < 7)
    }
    if ([93.6, 137.6].some(t => Math.abs(seconds - t) < .017)) {
      assert.equal(flight.shape, 'heart')
      assert.ok(flight.heart > .97)
      const reverse = view.clone().invert()
      const path = flight.path.map(p => p.clone().applyQuaternion(reverse))
      assert.ok(path[8].x > 4 && path[24].x < -4)
      assert.ok(path[16].y < -3 && path[4].y > path[0].y)
      assert.ok(flight.turns.every(value => value === 0))
    }
  }
  assert.equal(shapes.size, 7)
})

test('each photo turns once across the two refrains and stays upright elsewhere', () => {
  const director = createChoreography()
  const angles = Array(32).fill(0)
  const previous = Array(32).fill(0)
  let peak = 0
  for (let t = show.start; t < show.end; t += 1 / 60) {
    const flight = director.update(track(t), t * 1000, 1 / 60, true, false)
    director.place(view, 0)
    let active = 0
    flight.turns.forEach((angle, i) => {
      const step = angle - previous[i]
      const delta = Math.atan2(Math.sin(step), Math.cos(step))
      assert.ok(Math.abs(delta) < .1)
      angles[i] += Math.abs(delta)
      previous[i] = angle
      if (!angle) return
      active++
      assert.equal(flight.heart, 1)
      assert.ok(i % 2 === 0 ? t >= 93.6 && t < 98 : t >= 137.6 && t < 142.35)
    })
    peak = Math.max(peak, active)
  }
  assert.ok(peak > 0 && peak <= 16)
  for (const value of angles) assert.ok(Math.abs(value - 2 * Math.PI) < .001)
})

test('unknown music and reduced motion do not trigger chorus turns', () => {
  const director = createChoreography()
  for (const [song, reduced] of [[track(95), false], [{ seconds: 39, bpm: 150 }, false], [track(95), true]]) {
    const flight = director.update(song, 1000, .1, true, reduced)
    director.place(view, .4)
    assert.equal(flight.turns.some(Boolean), song.beatStart !== undefined && !reduced)
  }
})

test('silence, manual override and reduced motion return control to the viewer', () => {
  const director = createChoreography()
  let pose
  for (let i = 0; i < 40; i++) pose = director.update(track(64), 1000 + 32*i, .032, true, false)
  assert.ok(pose.amount > .95)
  director.hold(2300)
  for (let i = 0; i < 40; i++) pose = director.update(track(64), 2300 + 32*i, .032, true, false)
  assert.ok(pose.amount < .01)
  for (let i = 0; i < 60; i++) pose = director.update(track(64, 0), 6000 + 32*i, .032, true, false)
  assert.ok(pose.amount < .01)
  assert.equal(director.update(track(64), 9000, .032, true, true).amount, 0)
})

test('a stronger signal changes the motion without moving the musical cue', () => {
  const position = level => {
    const director = createChoreography()
    for (let i = 0; i < 60; i++) director.update(track(60 + i/60, level), i*1000/60, 1/60, true, false)
    const f = director.update(track(61, level), 1000, 1/60, true, false)
    director.place(view, .25)
    assert.equal(f.shape, 'orbit')
    return f.path[3]
  }
  assert.ok(position(.9).distanceTo(position(.1)) > .5)
})

test('the final long note launches from the crown, lands once, and holds until replay', () => {
  const director = createChoreography()
  const frame = seconds => director.update(track(seconds), seconds * 1000, 1 / 60, true, false)
  assert.ok(show.end - show.start < 93 && show.end < 149.5)
  assert.equal(frame(137.6).shape, 'heart')
  assert.equal(frame(142.3).shape, 'heart')
  assert.equal(frame(144.95).shape, 'tree')
  assert.equal(frame(145.5).summit, 1)
  assert.equal(frame(145.5).descent, 0)
  assert.ok(Math.abs(frame(147.025).descent - .5) < .001)
  assert.equal(frame(148.55).descent, 1)
  assert.equal(frame(show.end).settled, 1)
  const stopped = director.update(null, 150000, 1 / 60, true, false)
  assert.equal(stopped.settled, 1)
  assert.equal(stopped.amount, 0)
  assert.equal(frame(56.62).summit, 0)
})
