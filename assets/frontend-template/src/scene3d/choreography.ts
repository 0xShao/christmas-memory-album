import { MathUtils, Vector3, type Quaternion } from 'three'
import type { MusicPlayback } from '../music'
import { gatherBeat, show } from '../show.ts'

const tau = Math.PI * 2
const ramp = MathUtils.smoothstep
const count = 32
type Shape = 'tree' | 'orbit' | 'heart' | 'cascade' | 'drift' | 'film' | 'wheel'
type Cue = [beat: number, shape: Shape, transition: number]

// The two refrains have a longer, steady heart before the next transition.
const verses: Cue[] = [
  [0, 'tree', 0], [3, 'orbit', 5], [13, 'heart', 4], [23, 'cascade', 4],
  [33, 'tree', 5], [43, 'film', 5], [55, 'drift', 5], [68, 'wheel', 5],
  [79, 'tree', 5], [88, 'heart', 4], [108, 'orbit', 4], [114, 'tree', 5],
  [124, 'cascade', 4], [139, 'film', 5], [151, 'wheel', 4], [164, 'drift', 6],
  [181, 'tree', 6], [197, 'heart', 5],
]
const excerpt: Cue[] = [...verses, [gatherBeat, 'tree', 6]]
const loop: Cue[] = [
  ...verses, [211, 'film', 5], [225, 'orbit', 4],
  [239, 'cascade', 4], [252, 'tree', 6], [266, 'drift', 5], [284, 'wheel', 6],
  [292, 'tree', 4], [303, 'orbit', 5], [316, 'film', 4], [328, 'cascade', 5],
  [342, 'heart', 4], [355, 'tree', 5], [369, 'heart', 6], [385, 'wheel', 5],
  [400, 'drift', 5], [412, 'orbit', 5], [428, 'heart', 6], [446, 'tree', 8],
]

// Resample by arc length so the lobes and the point don't pile up with photos.
function heartOutline() {
  const path: Vector3[] = []
  const lengths = [0]
  for (let i = 0; i <= 512; i++) {
    const t = tau * i / 512
    const p = new Vector3(4.46 * Math.sin(t) ** 3,
      .27 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.4), 0)
    if (i) lengths.push(lengths[i - 1] + p.distanceTo(path[i - 1]))
    path.push(p)
  }
  return Array.from({ length: count }, (_, i) => {
    const d = i / count * lengths[512]
    const j = Math.max(1, lengths.findIndex(length => length >= d))
    return path[j - 1].clone().lerp(path[j], (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1]))
  })
}

const heart = heartOutline()
export type Flight = {
  beat: number
  amount: number
  spin: number
  leap: number
  energy: number
  returnLight: number
  heart: number
  stillness: number
  motion: number
  tempo: number
  playing: boolean
  scored: boolean
  summit: number
  descent: number
  settled: number
  shape: Shape
  path: Vector3[]
  turns: Float32Array
}

// Camera-local coordinates keep the silhouette legible during a dolly or orbit.
function pose(out: Vector3, shape: Shape, i: number, phase: number, pulse: number, energy: number) {
  const a = tau * i / count
  const lane = i < 16 ? 1 : -1
  const u = (i % 16) / 15
  switch (shape) {
    case 'heart': {
      const p = heart[i]
      const size = .96 + pulse * .066
      return out.set(p.x * size, p.y * size + .15, .32 * Math.sin(a * 3 + phase * .36))
    }
    case 'orbit': {
      const t = 2 * a + lane * phase * .315 + (lane < 0 ? .25 : 0)
      const r = 4.05 + energy * .44
      return out.set(r * Math.cos(t), lane * 1.42 + Math.sin(t + .58 * lane) * 1.25, r * .83 * Math.sin(t))
    }
    case 'wheel': {
      const t = a + phase * .18
      const radius = 3.48 + .53 * Math.cos(5 * a + phase * .49) + pulse * .34
      return out.set(radius * Math.cos(t), radius * Math.sin(t) * .91, 1.36 * Math.sin(3 * t + phase * .28))
    }
    case 'cascade': {
      // Two counter-flowing strings of gifts trace ballistic arcs.
      const wave = phase * .74 - u * 4.6
      const x = (u * 2 - 1) * .93 + .13 * Math.sin(wave)
      return out.set(x * 4.54 * lane, (1 - x * x) * (4.18 + energy * .64) - 2.52 + lane * .94,
        Math.cos(wave) * 1.02 + .64 * lane)
    }
    case 'film': {
      const t = 2 * a + phase * .244
      return out.set(Math.sin(t) * 4.45, lane * 1.61 + Math.cos(t) * 1.04 + Math.sin(t + phase * .13) * .66, Math.cos(t) * 2.58)
    }
    case 'drift': {
      const phi = i * 2.399963 + .11 * Math.sin(phase * .38)
      const r = .91 + 3.42 * Math.sqrt(i / count)
      return out.set(r * Math.cos(phi) + .26 * Math.sin(a * 5 + phase * .46),
        r * .80 * Math.sin(phi) + .31 * Math.cos(a * 3 + phase * .28), Math.sin(u * 7 + phase * .23) * 2.28)
    }
    case 'tree': return out.set(0, 0, 0)
  }
}

export function createChoreography() {
  const flight: Flight = {
    beat: 0, amount: 0, spin: 0, leap: 0, energy: 0, returnLight: 0, heart: 0, stillness: 0,
    motion: 0, tempo: 1.5, playing: false, scored: false, shape: 'tree', summit: 0, descent: 0, settled: 0,
    path: Array.from({ length: count }, () => new Vector3()), turns: new Float32Array(count),
  }
  const next = new Vector3()
  let previousTime: number | null = null
  let clock = 0
  let strength = 0
  let quietFor = 0
  let holdUntil = 0
  let flow = 0
  let from: Shape = 'tree'
  let to: Shape = 'tree'
  let transition = 0

  return {
    hold(now: number) { holdUntil = now + 3200 },
    resetFinale() {
      flight.summit = flight.descent = flight.settled = 0
      flight.scored = false
    },
    update(track: MusicPlayback | null, now: number, dt: number, enabled: boolean, reduced: boolean) {
      if (track) {
        const { seconds, bpm, beatStart = 0, bass, melody } = track
        const step = previousTime === null ? 0 : seconds - previousTime
        const energy = Math.max(bass ?? .55, melody ?? .55)
        quietFor = energy < .035 ? quietFor + dt : 0
        flight.energy = MathUtils.damp(flight.energy, energy, 8, dt)
        const speed = bpm ? bpm / 60 : 1.25 + flight.energy * 1.3
        flight.tempo = speed
        if (bpm) clock = Math.max(0, seconds - beatStart) * speed
        else if (previousTime === null || Math.abs(step) > 1) {
          if (previousTime === null || step >= 0 || seconds > .35) clock = seconds * 1.92
        } else clock += Math.max(0, step) * speed
        // Integrate velocity, not position, so a sudden drum hit never teleports the photos.
        if (previousTime === null || Math.abs(step) > 1) flow = clock
        else flow += Math.max(0, step) * speed * (.59 + .71 * flight.energy + .22 * (melody ?? .4))
        previousTime = seconds
      } else {
        previousTime = null
        quietFor = 0
      }

      const running = track && enabled && now >= holdUntil && quietFor < .45
      flight.playing = !!track && !reduced
      if (track || reduced) {
        flight.scored = track?.beatStart !== undefined
        const t = flight.scored && track && !reduced ? track.seconds : 0
        flight.summit = ramp(t, show.gather, show.launch - .3)
        flight.descent = MathUtils.clamp((t - show.launch) / (show.landing - show.launch), 0, 1)
        flight.settled = ramp(t, show.landing, show.end - .15)
      }
      strength = reduced ? 0 : MathUtils.damp(strength, running ? 1 : 0, running ? 4.4 : 6, dt)
      const score = flight.scored ? excerpt : loop
      const beat = flight.scored ? clock : clock % 464
      let index = 0
      while (index + 1 < score.length && score[index + 1][0] <= beat) index++
      const [start, shape, duration] = score[index]
      transition = duration ? ramp(beat - start, 0, duration) : 1
      from = score[Math.max(0, index - 1)][1]
      to = shape
      const weight = (name: Shape) => (from === name ? 1 - transition : 0) + (to === name ? transition : 0)
      flight.shape = shape
      flight.beat = beat
      flight.motion = strength
      flight.amount = strength * (1 - weight('tree'))
      flight.heart = weight('heart')
      flight.stillness = flight.heart + weight('film') + weight('wheel')
      flight.spin = flow * .35
      flight.leap = weight('cascade') * (.5 + .5 * Math.sin(flow * .8))
      flight.returnLight = shape === 'tree' && index > 0 ? strength * Math.sin(transition * Math.PI) : 0
      return flight
    },
    place(view: Quaternion, pulse: number) {
      flight.turns.fill(0)
      if (flight.amount < .001) return
      // Alternate frames keep the heart readable. The second wave travels back up.
      const { beat } = flight
      const first = beat >= 93 && beat < 103
      const second = beat >= 203 && beat < 213
      const wave = flight.scored && (first || second)
      for (let i = 0; i < count; i++) {
        const p = flight.path[i]
        const delay = ((i * 11) % count) / count
        const t = ramp(transition, delay * .21, .79 + delay * .21)
        const a = from === 'tree' ? to : from
        const b = to === 'tree' ? from : to
        pose(p, a, i, flow, pulse, flight.energy)
        if (a !== b) p.lerp(pose(next, b, i, flow, pulse, flight.energy), t)
        p.y += 4 * t * (1 - t) * (.35 + delay * .84)
        p.applyQuaternion(view)
        if (wave && i % 2 === (first ? 0 : 1)) {
          const distance = Math.min(i, count - i) / (count / 2)
          const start = first ? 93 + 5 * distance : 203 + 5 * (1 - distance)
          const progress = ramp(beat - start, 0, 4.5)
          if (progress < 1) flight.turns[i] = (first ? 1 : -1) * tau * progress
        }
      }
    },
  }
}

export function flyPhoto(position: Vector3, index: number, flight: Flight) {
  const blend = ramp(flight.amount, (index % 5) * .045, .82 + (index % 5) * .045)
  position.lerp(flight.path[index], blend)
  position.y += 4 * blend * (1 - blend) * (.48 + (index % 4) * .18)
  return blend
}
