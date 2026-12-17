import { MathUtils, type Vector3 } from 'three'
import type { MusicPlayback } from '../music'

const tau = Math.PI * 2
const phrase = 32
const ramp = MathUtils.smoothstep

export type Flight = {
  beat: number
  amount: number
  spin: number
  leap: number
  energy: number
  returnLight: number
}

// Each phrase has a launch, three counter-rotating rings, a cascade and a spiral home.
export function createChoreography() {
  const flight: Flight = { beat: 0, amount: 0, spin: 0, leap: 0, energy: 0, returnLight: 0 }
  let previousTime: number | null = null
  let clock = 0
  let strength = 0
  let quietFor = 0
  let holdUntil = 0

  return {
    hold(now: number) {
      holdUntil = now + 3200
    },
    update(track: MusicPlayback | null, now: number, dt: number, enabled: boolean, reduced: boolean) {
      if (track) {
        const { seconds, bpm, beatStart = 0, bass, melody } = track
        const musicTime = seconds - beatStart
        const step = previousTime === null ? 0 : seconds - previousTime
        if (bpm && musicTime >= 0) {
          clock = musicTime * bpm / 60
        } else if (previousTime === null || Math.abs(step) > 1) {
          // Keep short audio loops moving through the phrase even when the file restarts.
          if (previousTime === null || step >= 0 || seconds > .35) clock = seconds * 1.92
        } else {
          clock += Math.max(0, step) * 1.92
        }
        previousTime = seconds
        const energy = Math.max(bass ?? .55, melody ?? .55)
        quietFor = energy < .035 ? quietFor + dt : 0
        flight.energy = MathUtils.damp(flight.energy, energy, 8, dt)
      } else {
        previousTime = null
        quietFor = 0
      }

      const running = track && enabled && now >= holdUntil && quietFor < .45
      strength = reduced ? 0 : MathUtils.damp(strength, running ? 1 : 0, running ? 4.4 : 6, dt)
      const beat = clock % phrase
      const direction = Math.floor(clock / phrase) % 2 === 0 ? 1 : -1
      const launch = ramp(beat, 1, 7)
      const returnHome = ramp(beat, 22, 30)
      flight.beat = beat
      flight.amount = strength * launch * (1 - returnHome)
      flight.spin = direction * tau * (.28 * launch + (beat - 7) / 15 + .73 * returnHome)
      flight.leap = ramp(beat, 14, 18) * (1 - ramp(beat, 18, 22))
      flight.returnLight = strength * ramp(beat, 24, 26) * (1 - ramp(beat, 30, 32))
      return flight
    },
  }
}

export function flyPhoto(position: Vector3, index: number, flight: Flight, accent: number) {
  const { beat, spin, energy, amount } = flight
  const band = index % 3
  const lane = band - 1
  const order = Math.floor(index / 3)
  const delay = ((index * 7) % 11) / 10
  const release = ramp(beat, 1 + delay * 2, 5.5 + delay * 1.5)
  const land = ramp(beat, 22 + delay * 2, 28 + delay * 2)
  const blend = amount * release * (1 - land)
  const phase = tau * (order + .31 * band) / (band === 2 ? 10 : 11)
  const angle = phase + spin * (lane === 0 ? -1 : 1) + .34 * lane
  const radius = 4.32 - Math.abs(lane) * .83 + energy * .46 + accent * .4
  const x = Math.cos(angle) * radius
  const z = Math.sin(angle) * radius
  const y = lane * 2.04 + Math.cos(angle + band) * .61

  // Stagger each ring and bow its path outwards so the arcs don't all cross at the centre.
  const jump = MathUtils.clamp((beat - 13 - delay * 3.9 - band * .8) / 4.55, 0, 1)
  const arc = 4 * jump * (1 - jump)
  const across = 1 - 2 * jump
  const lift = arc * (2.62 - 1.45 * lane + .65 * energy)
  const liftOff = 4 * release * (1 - release) * (.8 + .84 * delay)
  const bow = (lane === 0 ? -.88 : .86) * arc
  position.x = MathUtils.lerp(position.x, x * across - z * bow, blend)
  position.z = MathUtils.lerp(position.z, z * across + x * bow, blend)
  position.y = MathUtils.lerp(position.y, y + lift + liftOff, blend)
  return blend
}
