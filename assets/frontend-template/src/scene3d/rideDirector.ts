import { MathUtils } from 'three'
import type { Flight } from './choreography'

export type Ride = 'ski' | 'bike' | 'chute'
type Trick = 'flip' | 'wheelie' | 'kiss'
const { clamp, lerp, smoothstep, smootherstep } = MathUtils

// Downbeats in the fast section. Let the long bridge and the fade breathe.
const sections: [number, Ride][] = [
  [0, 'ski'], [40, 'bike'], [88, 'chute'], [128, 'ski'], [176, 'bike'],
  [216, 'chute'], [296, 'bike'], [352, 'ski'],
]
const tricks: [number, Trick][] = [
  [1, 'flip'], [17, 'kiss'], [28, 'flip'], [48, 'wheelie'], [64, 'wheelie'], [76, 'kiss'],
  [93, 'kiss'], [136, 'flip'], [152, 'flip'], [165, 'kiss'], [184, 'wheelie'], [202, 'kiss'],
  [240, 'kiss'], [304, 'wheelie'], [324, 'kiss'], [344, 'kiss'],
]

export function createRideDirector() {
  const pose = {
    mode: 'ski' as Ride, ski: 1, bike: 0, chute: 0, height: .585, change: 0,
    flip: 0, tuck: 0, jump: 0, wheelie: 0, kiss: 0, reach: 0, heart: 0, trick: '' as Trick | '',
  }
  let fromSki = 1, fromBike = 0, mix = 1
  let lastBeat = -1, lastBar = -1, elapsedBeats = 0, nextChange = 40
  let lastScored = false, lastModeBeat = -40, actionBeat = 0
  let desiredHeight = pose.height
  let tempo = 2.5
  let energy = 0
  let onAir = false

  function change(mode: Ride, beat: number) {
    if (pose.mode === mode || mix < 1 || pose.trick || elapsedBeats - lastModeBeat < 32) return
    fromSki = pose.ski
    fromBike = pose.bike
    mix = 0
    pose.mode = mode
    lastModeBeat = elapsedBeats
    nextChange = beat + 40
  }

  return (flight: Flight, dt: number, visible: boolean) => {
    const { beat, playing, scored } = flight
    const step = beat - lastBeat
    const restart = lastBeat < 0 || scored !== lastScored || step < -1 || step > 2
    const advancing = playing && visible
    const delta = advancing && !restart ? Math.max(0, step) : 0
    if (playing) {
      tempo = flight.tempo
      energy = MathUtils.damp(energy, flight.energy, 3, dt)
      if (restart) {
        lastBar = -1
        if (lastScored && lastBeat >= 354 && scored && beat < 4) {
          desiredHeight = .585
          lastModeBeat = elapsedBeats - 40
        }
      }
      lastBeat = beat
      lastScored = scored
    }
    elapsedBeats += delta
    // With untimed audio keep counting across short loops, then wait for a strong bar.
    const cursor = scored ? beat : elapsedBeats
    const bar = Math.floor(cursor / 4)
    const audible = energy > .23 && flight.energy > .16
    if (advancing && audible && bar !== lastBar && cursor % 4 < .6) {
      lastBar = bar
      if (scored && (beat < 344 || beat >= 352) && beat < 376) {
        let i = 0
        while (i + 1 < sections.length && sections[i + 1][0] <= beat) i++
        change(sections[i][1], cursor)
      } else if (!scored && cursor >= nextChange) {
        change(pose.mode === 'ski' ? 'bike' : pose.mode === 'bike' ? 'chute' : 'ski', cursor)
      }
    }

    if (scored && flight.summit > 0 && pose.mode !== 'ski') {
      pose.trick = ''
      lastModeBeat = -40
      mix = 1
      change('ski', cursor)
    }
    if (advancing && audible && mix >= 1 && !pose.trick && flight.motion > .65) {
      const cue = scored ? tricks.find(([at]) => beat >= at && beat < at + .5) : undefined
      const local = cursor - nextChange + 40
      const trick = scored ? cue?.[1] : local >= 8 && local < 8.5
        ? (pose.mode === 'ski' ? 'flip' : pose.mode === 'bike' ? 'wheelie' : 'kiss')
        : local >= 24 && local < 24.5 ? 'kiss' : undefined
      if (trick && (trick === 'kiss' || (trick === 'flip' ? pose.mode === 'ski' : pose.mode === 'bike'))) {
        pose.trick = trick
        actionBeat = 0
      }
    }

    // Finish a takeoff or equipment handoff gracefully if playback is paused.
    const tick = advancing && !restart ? Math.min(delta, .24) : dt * tempo
    mix = Math.min(1, mix + tick / 4)
    const blend = smootherstep(mix, 0, 1)
    pose.ski = lerp(fromSki, Number(pose.mode === 'ski'), blend)
    pose.bike = lerp(fromBike, Number(pose.mode === 'bike'), blend)
    pose.chute = Math.max(0, 1 - pose.ski - pose.bike)
    pose.change = 4 * blend * (1 - blend)
    if (advancing && (cursor < 400 || !scored)) {
      // Travel down, climb back up, then sail off the summit. No position reset on a cue.
      const velocity = -.0135 * pose.ski + .0156 * pose.bike - .0044 * pose.chute
      desiredHeight = clamp(desiredHeight + delta * velocity, .065, .77)
    }
    pose.height = MathUtils.damp(pose.height, desiredHeight, 5, dt)

    if (pose.trick) actionBeat += tick
    const b = actionBeat
    const flip = pose.trick === 'flip'
    const f = clamp((b - .65) / 3.35, 0, 1)
    pose.flip = flip ? smootherstep(f, 0, 1) : 0
    pose.jump = flip ? 4 * f * (1 - f) : 0
    pose.tuck = flip ? .72 * Math.sin(Math.PI * smoothstep(b, 0, .8))
      + Math.sin(Math.PI * smoothstep(f, .12, .88)) + .82 * Math.sin(Math.PI * smoothstep(b, 4, 5)) : 0
    pose.wheelie = pose.trick === 'wheelie' ? smootherstep(b, 0, 1.7) * (1 - smootherstep(b, 3.1, 5)) : 0
    pose.kiss = pose.trick === 'kiss' ? smoothstep(b, 0, 1.1) * (1 - smoothstep(b, 2.6, 4.3)) : 0
    pose.reach = pose.trick === 'kiss' ? smootherstep(b, 1.35, 2.4) : 0
    pose.heart = pose.trick === 'kiss' ? clamp((b - 1.85) / 3.12, 0, 1) : 0
    if (actionBeat >= 5) pose.trick = ''
    // Never freeze an inverted pose when reduced motion is switched on mid-jump.
    if (!playing && onAir && dt === 0) {
      pose.trick = ''
      pose.flip = pose.jump = pose.tuck = pose.wheelie = pose.kiss = pose.heart = 0
    }
    onAir = playing
    return pose
  }
}

export type RidePose = ReturnType<ReturnType<typeof createRideDirector>>
