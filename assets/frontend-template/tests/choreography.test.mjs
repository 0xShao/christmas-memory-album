import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { createChoreography, flyPhoto } from '../src/scene3d/choreography.ts'

const view = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1.78)
const track = (seconds, level = .7) => ({ seconds, bpm: 150, beatStart: 56.75, bass: level, melody: level })

test('the song visits each formation and the title lines land on hearts', () => {
  const director = createChoreography()
  const shapes = new Set()
  const point = new Vector3()
  for (let frame = 0; frame < 185 * 30; frame++) {
    const seconds = 56.62 + frame / 30
    const flight = director.update(track(seconds), frame * 1000 / 30, 1 / 30, true, false)
    director.place(view, .5)
    shapes.add(flight.shape)
    for (let i = 0; i < 32; i++) {
      flyPhoto(point.set(0, 0, 0), i, flight)
      assert.ok(point.length() < 7)
    }
    if ([93.6, 137.6, 195.2].some(t => Math.abs(seconds - t) < .017)) {
      assert.equal(flight.shape, 'heart')
      assert.ok(flight.heart > .97)
      const reverse = view.clone().invert()
      const path = flight.path.map(p => p.clone().applyQuaternion(reverse))
      assert.ok(path[8].x > 4 && path[24].x < -4)
      assert.ok(path[16].y < -3 && path[4].y > path[0].y)
      assert.ok(flight.rolls.every(value => value === 0))
    }
  }
  assert.equal(shapes.size, 7)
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
  assert.equal(frame(195.2).shape, 'heart')
  assert.equal(frame(201.98).shape, 'tree')
  assert.equal(frame(202.2).summit, 1)
  assert.equal(frame(202.2).descent, 0)
  assert.ok(Math.abs(frame(204.625).descent - .5) < .001)
  assert.equal(frame(207.05).descent, 1)
  assert.equal(frame(207.96).settled, 1)
  const stopped = director.update(null, 209000, 1 / 60, true, false)
  assert.equal(stopped.settled, 1)
  assert.equal(stopped.amount, 0)
  assert.equal(frame(56.62).summit, 0)
})
