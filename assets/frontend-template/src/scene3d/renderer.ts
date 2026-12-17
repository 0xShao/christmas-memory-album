import * as THREE from 'three'
import type { MusicPlayback } from '../music'
import type { Point } from '../tree'
import { createChoreography } from './choreography'
import { trackPoint } from './santa'
import { addPhotoOrnaments } from './photos'
import { addTreeVisuals, maxTreeParticles } from './treeVisual'

export type AlbumScene = {
  position(index: number): Point
  replay(): void
  spreadPhotos(open: boolean): void
  finishIntro(): void
  burst(origin: Point): void
  setPhotoSources?(sources: string[]): void
  setPlayerOpen?(open: boolean): void
  holdTree?(): void
  destroy(): void
}

const ease = (value: number) => value * value * (3 - 2 * value)
const clamp = (value: number) => THREE.MathUtils.clamp(value, 0, 1)
const introLength = 2380
const transitionLength = 1120

type Drag = { id: number; x: number; y: number; startX: number; startY: number; moved: boolean }

function makeFireworks(scene: THREE.Scene, texture: THREE.Texture) {
  const count = 84
  const points = new Float32Array(count * 3)
  const geometry = new THREE.BufferGeometry()
  const attribute = new THREE.BufferAttribute(points, 3)
  attribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', attribute)
  const material = new THREE.PointsMaterial({
    color: '#ffd78e', map: texture, size: .115, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0,
  })
  const sparks = new THREE.Points(geometry, material)
  sparks.frustumCulled = false
  sparks.visible = false
  sparks.renderOrder = 2
  scene.add(sparks)

  const start = new THREE.Vector3()
  const across = new THREE.Vector3()
  const down = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const speeds = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996
    const speed = 1.4 + Math.random() * 4.2
    return [Math.cos(angle) * speed, Math.sin(angle) * speed] as const
  })
  let begun = -Infinity

  return {
    launch(origin: Point, camera: THREE.PerspectiveCamera, width: number, height: number) {
      camera.getWorldDirection(axis)
      start.set(origin.x * 2 / width - 1, 1 - origin.y * 2 / height, 0).unproject(camera).sub(camera.position)
      start.multiplyScalar(9.3 / start.dot(axis)).add(camera.position)
      across.setFromMatrixColumn(camera.matrixWorld, 0)
      down.setFromMatrixColumn(camera.matrixWorld, 1)
      begun = performance.now()
      sparks.visible = true
    },
    update(now: number) {
      if (!sparks.visible) return
      const age = (now - begun) / 800
      if (age >= 1) {
        sparks.visible = false
        return
      }
      const drift = (1 - (1 - age) ** 2) * .55
      for (let index = 0; index < count; index++) {
        const [x, y] = speeds[index]
        const vertical = y * drift - age ** 2 * .55
        const offset = index * 3
        points[offset] = start.x + across.x * x * drift + down.x * vertical
        points[offset + 1] = start.y + across.y * x * drift + down.y * vertical
        points[offset + 2] = start.z + across.z * x * drift + down.z * vertical
      }
      material.opacity = (1 - age) ** 1.35 * .9
      attribute.needsUpdate = true
    },
  }
}

export function mountThreeAlbum(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  buttons: HTMLButtonElement[],
  initialPhotos: string[],
  playback: () => MusicPlayback | null,
  onContextLost: () => void,
): AlbumScene {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const mobile = matchMedia('(pointer: coarse)').matches || host.clientWidth <= 760
  const renderer = new THREE.WebGLRenderer({
    canvas, alpha: true, antialias: !mobile, powerPreference: mobile ? 'low-power' : 'high-performance',
  })
  renderer.setClearColor(0x0b1427, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.14
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(39, 1, .12, 85)
  const visuals = addTreeVisuals(scene)
  let dirty = true
  const invalidate = () => { dirty = true }
  const choreography = createChoreography()
  const photos = addPhotoOrnaments(scene, buttons, mobile, visuals.halo, invalidate)
  const fireworks = makeFireworks(scene, visuals.halo)
  photos.sources(initialPhotos)

  let width = 1
  let height = 1
  let playerOpen = false
  let distance = 14
  let drawnAt = 0
  let frame = 0
  let disposed = false
  let turn = .42
  let goalTurn = turn
  let tilt = .145
  let goalTilt = tilt
  let drag: Drag | null = null
  let momentum = 0
  let lastDragAt = 0
  const pointer = { x: 0, y: 0, active: false, attraction: 0 }
  let suppressClickUntil = 0
  let resumeSpin = 0
  let start = reduced.matches ? null : performance.now()
  let spreadTarget = 0
  let spread = 0
  let motion: { from: number; start: number; duration: number } | null = null
  let spreadCss = ''
  let cameraTime = 0
  let cameraMotion = 0
  const finish = trackPoint(0, new THREE.Vector3())
  const landing = new THREE.Vector3()
  let finaleView = 0
  let homeHeading: number | null = null
  let manualView = false
  let landed = false
  let dancePhase = 0
  let musicMotion = 0
  let musicAccent = 0
  let melody = 0

  const levels = mobile
    ? [{ count: 3650, dpr: 1.25 }, { count: 2550, dpr: 1 }, { count: 1750, dpr: .85 }]
    : [{ count: maxTreeParticles, dpr: 1.58 }, { count: 5200, dpr: 1.22 }, { count: 3250, dpr: 1 }]
  let level = 0
  let samples = 0
  let sampleMs = 0
  let slowWindows = 0

  function applyQuality() {
    const setting = levels[level]
    const dpr = Math.min(devicePixelRatio || 1, setting.dpr)
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    visuals.quality(setting.count, dpr)
    host.dataset.quality = String(level + 1)
    invalidate()
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    const compact = width <= 760
    const midpointX = compact ? .5 : .72
    const midpointY = compact ? (playerOpen ? .741 : .701) : .532
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const heightFit = (4.6 / tangent) / (compact ? (playerOpen ? .384 : .435) : .764)
    const widthFit = 3.66 / (2 * tangent * (width / height) * (compact ? .43 : .239))
    distance = Math.max(heightFit, widthFit)
    camera.aspect = width / height
    camera.setViewOffset(width, height, width * (.5 - midpointX), height * (.5 - midpointY), width, height)
    applyQuality()
  }

  function atSpread(time: number) {
    if (!motion) return spreadTarget
    const fraction = clamp((time - motion.start) / motion.duration)
    if (fraction >= 1) {
      motion = null
      delete host.dataset.morphing
      return spreadTarget
    }
    return THREE.MathUtils.lerp(motion.from, spreadTarget, ease(fraction))
  }

  function draw(time: number, elapsed: number) {
    const still = reduced.matches
    const intro = start === null ? 1 : ease(clamp((time - start) / introLength))
    if (intro >= 1 && start !== null) {
      start = null
      delete host.dataset.forming
    }
    spread = atSpread(time)

    const soundtrack = still ? null : playback()
    const beats = soundtrack && soundtrack.bpm
      ? (soundtrack.seconds - (soundtrack.beatStart ?? 0)) * soundtrack.bpm / 60
      : -1
    let accent = 0
    if (soundtrack) {
      // The recording opens in free time, then switches to a four-beat swing.
      dancePhase = beats < 0 ? soundtrack.seconds * 1.78 : beats * Math.PI / 2
      accent = beats < 0
        ? .28 + .22 * Math.sin(dancePhase) ** 2
        : Math.exp(-(beats % 1) * 5.6) * (Math.floor(beats) % 4 === 0 ? 1 : .7)
      if (soundtrack.bass !== undefined) {
        const lowPulse = clamp((soundtrack.bass - .22) * 1.5)
        accent = beats < 0 ? lowPulse : .52 * accent + .48 * lowPulse
      }
    }
    const damping = still ? 1 : 1 - Math.exp(-elapsed * 9)
    const melodyLevel = soundtrack?.melody === undefined ? 1 : clamp(soundtrack.melody * 1.65)
    melody = THREE.MathUtils.lerp(melody, soundtrack ? melodyLevel : 0, damping)
    musicMotion = THREE.MathUtils.lerp(musicMotion, soundtrack ? 1 : 0, damping)
    musicAccent = THREE.MathUtils.lerp(musicAccent, accent, damping)
    const automatic = !still && !drag && time > resumeSpin
    const flight = choreography.update(soundtrack, time, elapsed, automatic && intro === 1 && spreadTarget === 0, still)
    const sweep = flight.amount * (1 - spread)
    if (flight.summit < .001) {
      if (homeHeading !== null && finaleView > .95) turn = goalTurn = homeHeading
      homeHeading = null
      manualView = false
      landed = false
    } else if (homeHeading === null && !manualView) {
      const angle = Math.atan2(finish.x, finish.z) - turn
      homeHeading = turn + Math.atan2(Math.sin(angle), Math.cos(angle))
    }
    if ((drag?.moved || spreadTarget) && homeHeading !== null) {
      if (finaleView > .95) turn = goalTurn = homeHeading
      manualView = true
      homeHeading = null
    }
    finaleView = THREE.MathUtils.lerp(finaleView, homeHeading === null ? 0 : flight.summit * (1 - spread), damping)
    if (!drag && !still && Math.abs(momentum) > .001) {
      goalTurn += momentum * elapsed
      momentum *= Math.exp(-3.85 * elapsed)
    }
    if (automatic) {
      goalTurn += elapsed * (.126 + musicMotion * .033 + sweep * .17) * (1 - finaleView)
      cameraTime += elapsed * (.44 + musicMotion * .15)
    }
    cameraMotion = THREE.MathUtils.lerp(cameraMotion, automatic ? 1 - spread : 0, still ? 1 : 1 - Math.exp(-elapsed * 2.7))
    turn = THREE.MathUtils.lerp(turn, goalTurn, damping)
    tilt = THREE.MathUtils.lerp(tilt, goalTilt, damping)
    const cameraSweep = Math.sin(cameraTime) * (1 - musicMotion * .48) + Math.sin(dancePhase / 8) * musicMotion * .48
    const elevation = THREE.MathUtils.lerp(tilt + Math.sin(cameraTime * .56 - .6) * .15 * cameraMotion + sweep * (.12 + .16 * flight.leap), .09, finaleView)
    const heading = THREE.MathUtils.lerp(turn + Math.sin(cameraTime * .71) * .15 * cameraMotion, homeHeading ?? turn, finaleView)
    const pullBack = sweep * (.19 - flight.leap * .075)
    const dolly = distance * THREE.MathUtils.lerp(1 + (1 - intro) * .15 + pullBack + (.045 + cameraSweep * .079 - musicAccent * .025) * cameraMotion, 1.22 - flight.descent * .092, finaleView)
    const heightOffset = THREE.MathUtils.lerp(.24 + cameraSweep * .22 * cameraMotion, .63 - flight.descent * .60, finaleView)
    const radius = dolly * Math.cos(elevation)
    camera.position.set(Math.sin(heading) * radius, heightOffset + Math.sin(elevation) * dolly, Math.cos(heading) * radius)
    camera.lookAt(0, heightOffset, 0)
    camera.rotateZ((Math.sin(cameraTime * .72) * .024 * cameraMotion + Math.sin(flight.spin * .5) * .073 * sweep) * (1 - finaleView))
    camera.updateMatrixWorld()
    choreography.place(camera.quaternion, musicAccent)
    const formation = sweep > .05 ? flight.shape : 'tree'
    if (host.dataset.formation !== formation) host.dataset.formation = formation

    const cssValue = spread.toFixed(3)
    if (spreadCss !== cssValue) {
      spreadCss = cssValue
      host.style.setProperty('--scatter', cssValue)
    }
    const seconds = still ? 0 : time / 1000
    pointer.attraction = THREE.MathUtils.lerp(pointer.attraction, pointer.active && !drag && !still ? 1 : 0, damping)
    visuals.pointer(pointer.x, pointer.y, width, height, pointer.attraction)
    const ride = visuals.update(seconds, intro, spread, musicAccent, flight, camera)
    if (host.dataset.ride !== ride.mode) host.dataset.ride = ride.mode
    if (host.dataset.action !== ride.action) host.dataset.action = ride.action
    if (!landed && flight.descent === 1 && !still && spreadTarget === 0) {
      landed = true
      landing.copy(finish).project(camera)
      fireworks.launch({ x: (1 + landing.x) * width / 2, y: (1 - landing.y) * height / 2 }, camera, width, height)
    }
    photos.update(camera, {
      width, height, time: seconds, intro, spread, reduced: still, playerOpen, flight,
      dance: { phase: dancePhase, intensity: melody, accent: musicAccent },
    })
    fireworks.update(time)
    renderer.render(scene, camera)
    dirty = false
  }

  function tick(time: number) {
    if (disposed) return
    frame = requestAnimationFrame(tick)
    if (document.hidden || (reduced.matches && !dirty)) {
      drawnAt = 0
      return
    }
    const elapsed = drawnAt ? time - drawnAt : 16.67
    const cap = mobile && level === levels.length - 1 ? 29 : 0
    if (elapsed < cap) return
    drawnAt = time

    if (!reduced.matches && !start && !motion && level < levels.length - 1) {
      samples++
      sampleMs += Math.min(elapsed, 100)
      if (samples === 48) {
        slowWindows = sampleMs / samples > (mobile ? 25 : 23) ? slowWindows + 1 : 0
        if (slowWindows >= 2) {
          level++
          slowWindows = 0
          applyQuality()
        }
        sampleMs = samples = 0
      }
    }
    draw(time, Math.min(.048, elapsed / 1000))
  }

  function down(event: PointerEvent) {
    const target = event.target
    if (event.button !== 0 || drag || !(target === canvas || (target instanceof Element && target.closest('.photo-star')))) return
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false }
    lastDragAt = performance.now()
    // A flying photo can move out from under a fingertip between press and release.
    if (target instanceof Element) target.closest('.photo-star')?.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent) {
    if (event.pointerType === 'mouse' && !drag && !reduced.matches) {
      const bounds = host.getBoundingClientRect()
      pointer.x = event.clientX - bounds.left
      pointer.y = event.clientY - bounds.top
      pointer.active = true
    }
    if (!drag || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 5) {
      drag.moved = true
      host.dataset.dragging = 'true'
      host.setPointerCapture?.(event.pointerId)
    }
    if (drag.moved) {
      const now = performance.now()
      const speed = -dx * 8.3 / Math.max(10, now - lastDragAt)
      momentum = THREE.MathUtils.clamp(THREE.MathUtils.lerp(momentum, speed, .54), -4, 4)
      lastDragAt = now
      goalTurn -= dx * .0083
      if (event.pointerType !== 'touch') goalTilt = THREE.MathUtils.clamp(goalTilt + dy * .0047, -.06, .62)
      invalidate()
    }
    drag.x = event.clientX
    drag.y = event.clientY
  }

  function leave() {
    pointer.active = false
  }

  function end(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return
    if (event.type === 'lostpointercapture' && host.hasPointerCapture(event.pointerId)) return
    if (drag.moved) {
      if (performance.now() - lastDragAt > 100 || reduced.matches) momentum = 0
      resumeSpin = performance.now() + 1250
      suppressClickUntil = performance.now() + 280
    }
    drag = null
    delete host.dataset.dragging
  }

  function guardClick(event: MouseEvent) {
    const target = event.target
    if (event.detail > 0 && performance.now() < suppressClickUntil && target instanceof Element && target.closest('.photo-star')) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  function motionChange() {
    momentum = 0
    if (reduced.matches) {
      start = null
      motion = null
      delete host.dataset.forming
      delete host.dataset.morphing
    }
    invalidate()
  }

  function contextLost(event: Event) {
    event.preventDefault()
    onContextLost()
  }

  host.classList.add('canvas-ready')
  host.dataset.renderer = 'three'
  if (start !== null) host.dataset.forming = 'true'
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  reduced.addEventListener('change', motionChange)
  canvas.addEventListener('webglcontextlost', contextLost)
  host.addEventListener('pointerdown', down)
  host.addEventListener('pointermove', move, { passive: true })
  host.addEventListener('pointerleave', leave)
  host.addEventListener('pointerup', end)
  host.addEventListener('pointercancel', end)
  host.addEventListener('lostpointercapture', end)
  host.addEventListener('click', guardClick, true)
  resize()
  draw(performance.now(), 0)
  frame = requestAnimationFrame(tick)

  return {
    position: photos.position,
    holdTree() {
      choreography.hold(performance.now())
    },
    setPhotoSources(sources) {
      photos.sources(sources)
      invalidate()
    },
    setPlayerOpen(open) {
      if (playerOpen === open) return
      playerOpen = open
      if (width <= 760) resize()
    },
    replay() {
      momentum = 0
      choreography.resetFinale()
      choreography.hold(performance.now())
      spread = spreadTarget = 0
      motion = null
      start = reduced.matches ? null : performance.now()
      delete host.dataset.morphing
      if (start !== null) host.dataset.forming = 'true'
      invalidate()
    },
    finishIntro() {
      if (start === null) return
      start = null
      delete host.dataset.forming
      draw(performance.now(), 0)
    },
    spreadPhotos(open) {
      const wanted = Number(open)
      if (wanted === spreadTarget) return
      const now = performance.now()
      const from = atSpread(now)
      start = null
      delete host.dataset.forming
      spreadTarget = wanted
      if (reduced.matches) {
        motion = null
        delete host.dataset.morphing
        draw(now, 0)
        return
      }
      motion = { from, start: now, duration: transitionLength * Math.max(.38, Math.abs(wanted - from)) }
      host.dataset.morphing = 'true'
    },
    burst(origin) {
      if (!reduced.matches) fireworks.launch(origin, camera, width, height)
    },
    destroy() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', motionChange)
      canvas.removeEventListener('webglcontextlost', contextLost)
      host.removeEventListener('pointerdown', down)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', end)
      host.removeEventListener('pointercancel', end)
      host.removeEventListener('lostpointercapture', end)
      host.removeEventListener('click', guardClick, true)
      photos.dispose()
      const geometries = new Set<THREE.BufferGeometry>()
      const materials = new Set<THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose()
        if ('geometry' in object && object.geometry instanceof THREE.BufferGeometry) geometries.add(object.geometry)
        if ('material' in object) {
          const value = object.material
          for (const material of Array.isArray(value) ? value : [value]) {
            if (material instanceof THREE.Material) materials.add(material)
          }
        }
      })
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) material.dispose()
      visuals.halo.dispose()
      renderer.dispose()
      host.classList.remove('canvas-ready')
      delete host.dataset.renderer
      delete host.dataset.forming
      delete host.dataset.morphing
      delete host.dataset.dragging
      delete host.dataset.quality
      delete host.dataset.formation
      delete host.dataset.ride
      delete host.dataset.action
      host.style.removeProperty('--scatter')
    },
  }
}
