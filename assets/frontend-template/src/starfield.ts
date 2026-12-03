import { brightStars, garlandPoint, garlands, randomGenerator, starAnchors, treeDust } from './tree'
import type { Point } from './tree'

const colors = ['#ffdf9f', '#c5d7ff', '#f4b8ce', '#b2bcfd']
const tau = Math.PI * 2
const formationDuration = 2900
const scatterDuration = 1220

const random = randomGenerator(783)
const dust = Array.from({ length: 620 }, (_, index) => {
  const inCloud = index >= 460
  const x = inCloud ? (random() + random() + random() - 1.5) * 0.82 : random()
  const y = inCloud ? -x * 0.36 + (random() + random() + random() - 1.5) * 0.69 : random()
  return {
    x, y, inCloud,
    size: 0.25 + random() ** 3 * 1.32,
    opacity: 0.14 + random() ** 1.45 * (inCloud ? 0.53 : 0.63),
    phase: random() * tau,
    color: colors[Math.floor(random() * colors.length)],
  }
})

const approachPaths = [...treeDust, ...starAnchors].map(() => ({
  angle: random() * tau,
  radius: 0.26 + random() ** 0.6 * 1.58,
  stagger: random() * 0.28,
  turns: 0.76 + random() * 0.35,
}))

const galaxy = approachPaths.map((star) => ({
  angle: star.angle + star.radius * 2.7,
  depth: Math.min(star.radius / 1.85, 1),
}))

const scatterSlots = [5, 6, 6, 5, 6, 4].flatMap((count, row) =>
  Array.from({ length: count }, (_, column) => ({
    x: (column + (6 - count) * .5) / 5 + (random() - .5) * .034,
    y: row / 5 + (random() - .5) * .063,
    bend: Math.sin(column * 1.3 + row * .82),
    shift: Math.cos(row * 1.75 + column * .85),
  })),
)

function smoothstep(value: number) {
  return value * value * (3 - 2 * value)
}

type Particle = Point & {
  vx: number
  vy: number
  age: number
  life: number
  size: number
  color: string
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, tau)
  ctx.fill()
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - radius)
  ctx.quadraticCurveTo(x + radius * 0.17, y - radius * 0.16, x + radius * 0.78, y)
  ctx.quadraticCurveTo(x + radius * 0.17, y + radius * 0.16, x, y + radius)
  ctx.quadraticCurveTo(x - radius * 0.17, y + radius * 0.16, x - radius * 0.78, y)
  ctx.quadraticCurveTo(x - radius * 0.17, y - radius * 0.16, x, y - radius)
  ctx.fill()
}

export function mountStarfield(host: HTMLElement, canvas: HTMLCanvasElement, buttons: HTMLButtonElement[]) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const compact = window.matchMedia('(max-width: 760px)')
  const pointer = { x: 0, y: 0, strength: 0, active: false }
  const positions = starAnchors.map(() => ({ x: 0, y: 0 }))
  const sparks: Particle[] = []
  const trail: Particle[] = []
  const ripples: (Point & { age: number })[] = []
  const glow = document.createElement('canvas')
  glow.width = 64
  glow.height = 64
  const glowContext = glow.getContext('2d')
  if (glowContext) {
    const gradient = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255, 228, 169, .86)')
    gradient.addColorStop(0.19, 'rgba(255, 190, 115, .37)')
    gradient.addColorStop(1, 'rgba(255, 166, 124, 0)')
    glowContext.fillStyle = gradient
    glowContext.fillRect(0, 0, 64, 64)
  }

  let width = 0
  let height = 0
  let centerX = 0
  let centerY = 0
  let spreadX = 0
  let spreadY = 0
  let frame = 0
  let lastTime = 0
  let formingSince: number | null = motion.matches ? null : performance.now()
  let lastMote: Point | null = null
  let scatter = 0
  let scatterTarget = 0
  let scatterTransition: { from: number; start: number; duration: number } | null = null
  let renderedScatter = ''

  function scatterAt(time: number) {
    if (!scatterTransition) return scatterTarget
    const phase = Math.max(0, Math.min(1, (time - scatterTransition.start) / scatterTransition.duration))
    const amount = scatterTransition.from + (scatterTarget - scatterTransition.from) * smoothstep(phase)
    if (phase === 1) {
      scatterTransition = null
      delete host.dataset.morphing
    }
    return amount
  }

  function paint(time: number, dt: number) {
    if (!ctx || !width || !height) return
    const reduced = motion.matches
    const progress = formingSince === null ? 1 : Math.max(0, Math.min(1, (time - formingSince) / formationDuration))
    if (progress >= 1 && formingSince !== null) {
      formingSince = null
      delete host.dataset.forming
    }
    scatter = scatterAt(time)
    const nextScatter = scatter.toFixed(3)
    if (renderedScatter !== nextScatter) {
      renderedScatter = nextScatter
      host.style.setProperty('--scatter', nextScatter)
    }
    const small = compact.matches
    const arc = Math.sin(scatter * Math.PI)
    const fieldCenterX = width * (small ? .5 : .723)
    const fieldCenterY = height * (small ? .702 : .512)
    const fieldRadiusX = width * (small ? .50 : .315)
    const fieldRadiusY = height * (small ? .228 : .405)
    pointer.strength += ((pointer.active && !reduced ? 1 : 0) - pointer.strength) * Math.min(1, dt * 9)
    if (reduced) pointer.strength = 0
    ctx.clearRect(0, 0, width, height)

    // Each particle moves toward the pointer only when it enters the attraction radius.
    function pull(x: number, y: number, travel: number, radius: number) {
      if (pointer.strength < 0.004) return { x, y }
      const dx = pointer.x - x
      const dy = pointer.y - y
      const distance = Math.hypot(dx, dy)
      if (distance < 1 || distance > radius) return { x, y }
      const amount = Math.min(distance * 0.44, travel * (1 - distance / radius) ** 1.6) * pointer.strength
      return { x: x + dx / distance * amount, y: y + dy / distance * amount }
    }

    function orbitPosition(x: number, y: number, index: number, moment: number) {
      const path = approachPaths[index]
      const local = Math.max(0, (moment - path.stagger) / (1 - path.stagger))
      const arrive = smoothstep(local)
      const orbit = path.angle + moment * tau * path.turns
      const distance = (1 - arrive) * path.radius
      return {
        x: centerX + (Math.cos(orbit) * distance + x * arrive) * spreadX,
        y: centerY + (Math.sin(orbit) * distance * 0.86 + y * arrive) * spreadY,
      }
    }

    function treePosition(x: number, y: number, index: number, travel: number) {
      if (progress < 1) return orbitPosition(x, y, index, progress)
      const treeX = centerX + x * spreadX
      const treeY = centerY + y * spreadY
      if (scatter === 0) return pull(treeX, treeY, travel, 175)

      const path = galaxy[index]
      const angle = path.angle + arc * .88
      let scatteredX = fieldCenterX + Math.cos(angle) * path.depth * fieldRadiusX
      let scatteredY = fieldCenterY + Math.sin(angle) * path.depth * fieldRadiusY
      let curlX = 0
      let curlY = 0
      if (index >= treeDust.length) {
        const slot = scatterSlots[((index - treeDust.length) * 13 + 10) % scatterSlots.length]
        const float = reduced ? 0 : Math.sin(time * .0008 + path.angle) * (small ? 1.2 : 3.3)
        scatteredX = width * ((small ? .092 : .483) + (slot.x + slot.shift * (small ? .016 : .032)) * (small ? .816 : .474))
        scatteredY = height * ((small ? .519 : .174) + (slot.y + slot.bend * (small ? .025 : .093)) * (small ? .344 : .641)) + float
        curlX = Math.cos(angle) * arc * Math.min(60, fieldRadiusX * .25)
        curlY = Math.sin(angle) * arc * Math.min(78, fieldRadiusY * .32)
      }
      return pull(
        treeX + (scatteredX - treeX) * scatter + curlX,
        treeY + (scatteredY - treeY) * scatter + curlY,
        travel * (1 - scatter * .65),
        175,
      )
    }

    for (const star of dust) {
      const x = star.inCloud ? centerX + star.x * spreadX : star.x * width
      const y = star.inCloud ? centerY + star.y * spreadY : star.y * height
      const point = pull(x, y, 34 + star.size * 10, 184)
      const shimmer = reduced ? 1 : 0.8 + Math.sin(time * 0.0018 + star.phase) * 0.2
      ctx.globalAlpha = star.opacity * shimmer
      ctx.fillStyle = star.color
      circle(ctx, point.x, point.y, star.size)
    }

    ctx.globalAlpha = (0.30 + 0.70 * smoothstep(progress)) * (1 - scatter)
    const orbitScale = Math.min(spreadX, spreadY)
    ctx.save()
    ctx.translate(centerX, centerY)
    ctx.translate(0, spreadY * 0.63)
    ctx.rotate(-0.16)
    ctx.lineWidth = 0.8
    ctx.strokeStyle = 'rgba(167, 184, 234, .19)'
    ctx.beginPath()
    ctx.ellipse(0, 0, orbitScale * 1.03, orbitScale * 0.24, 0, 0.08, Math.PI * 1.72)
    ctx.stroke()
    ctx.setLineDash([1.2, 5])
    ctx.strokeStyle = 'rgba(214, 181, 168, .23)'
    ctx.beginPath()
    ctx.ellipse(0, 0, orbitScale * 1.21, orbitScale * 0.32, 0, Math.PI * 0.05, Math.PI * 1.92)
    ctx.stroke()
    ctx.restore()

    if (progress > 0.73 && scatter < .82) {
      ctx.globalAlpha = smoothstep((progress - 0.73) / 0.27) * (1 - scatter / .82)
      ctx.lineWidth = 0.85
      ctx.strokeStyle = 'rgba(239, 193, 129, .31)'
      for (const garland of garlands) {
        ctx.beginPath()
        for (let step = 0; step <= 18; step++) {
          const target = garlandPoint(garland, step / 9 - 1)
          const point = pull(centerX + target.x * spreadX, centerY + target.y * spreadY, 18, 175)
          if (step === 0) ctx.moveTo(point.x, point.y)
          else ctx.lineTo(point.x, point.y)
        }
        ctx.stroke()
      }
    }

    if (scatter > 0) {
      ctx.save()
      ctx.translate(fieldCenterX, fieldCenterY)
      ctx.rotate(small ? -.13 : -.31)
      for (let ring = 0; ring < 3; ring++) {
        ctx.globalAlpha = scatter * (.33 - ring * .055)
        ctx.strokeStyle = ring === 0 ? '#b8b2ef' : '#8295e6'
        ctx.lineWidth = .75
        ctx.setLineDash(ring === 1 ? [1.5, 5] : [])
        ctx.beginPath()
        ctx.ellipse(0, 0, fieldRadiusX * (.83 - ring * .18), fieldRadiusY * (.75 - ring * .13), 0, ring * .8, Math.PI * 1.71 + ring * .8)
        ctx.stroke()
      }
      ctx.restore()
    }

    for (let index = 0; index < treeDust.length; index++) {
      const star = treeDust[index]
      const position = treePosition(star.x, star.y, index, 11 + star.size * 6)
      if (progress > 0.035 && progress < 0.83 && index % 13 === 0) {
        const earlier = orbitPosition(star.x, star.y, index, Math.max(0, progress - 0.036))
        ctx.globalAlpha = star.opacity * 0.32 * Math.sin(Math.PI * progress / 0.86)
        ctx.strokeStyle = star.color
        ctx.lineWidth = 0.7
        ctx.beginPath()
        ctx.moveTo(earlier.x, earlier.y)
        ctx.lineTo(position.x, position.y)
        ctx.stroke()
      }
      ctx.globalAlpha = star.opacity * (reduced ? 1 : 0.78 + Math.sin(time * 0.0021 + star.phase) * 0.22)
      ctx.fillStyle = star.color
      circle(ctx, position.x, position.y, star.size)
    }

    starAnchors.forEach((anchor, index) => {
      const phase = index * 1.72
      const drift = reduced ? 0 : Math.sin(time * 0.0012 + phase) * 1.6
      const point = treePosition(
        anchor.x + drift / spreadX,
        anchor.y + drift * 0.72 / spreadY,
        treeDust.length + index,
        index === 0 ? 14 : 21,
      )
      const previous = positions[index]
      if (scatterTransition && !reduced && (previous.x || previous.y)) {
        const dx = point.x - previous.x
        const dy = point.y - previous.y
        ctx.globalAlpha = .41 * arc
        ctx.strokeStyle = index % 3 === 0 ? '#e7c4ff' : '#edce96'
        ctx.lineWidth = index === 0 ? 1.55 : .8
        ctx.beginPath()
        ctx.moveTo(point.x - dx * 5, point.y - dy * 5)
        ctx.lineTo(point.x, point.y)
        ctx.stroke()
      }
      if (previous.x !== point.x || previous.y !== point.y) {
        positions[index] = point
        buttons[index].style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate(-50%, -50%)`
      }

      const isHero = index === 0
      const isBright = brightStars.has(index)
      const visited = buttons[index].dataset.visited === 'true'
      const twinkle = reduced ? 1 : 0.87 + Math.sin(time * 0.0027 + phase) * 0.13
      const radius = (isHero ? 22 : isBright ? 5.4 + index % 3 * 1.1 : 2.8 + index % 4 * 0.43) * twinkle
      const halo = isHero ? 137 : isBright ? 53 : 19

      ctx.globalAlpha = (isHero ? 0.88 : isBright ? 0.49 : 0.26) * twinkle
      ctx.drawImage(glow, point.x - halo / 2, point.y - halo / 2, halo, halo)
      ctx.globalAlpha = visited ? 0.61 : 0.94
      ctx.fillStyle = isHero || isBright ? '#ffedc4' : colors[index % colors.length]
      sparkle(ctx, point.x, point.y, radius)

      if (isHero && progress > 0.83 && scatter < 1) {
        const ringOpacity = smoothstep((progress - 0.83) / 0.17) * (1 - scatter)
        ctx.globalAlpha = 0.63 * twinkle * ringOpacity
        ctx.lineWidth = 0.8
        ctx.strokeStyle = '#f2cc88'
        ctx.beginPath()
        ctx.arc(point.x, point.y, 29, 0.13, 2.92)
        ctx.arc(point.x, point.y, 29, 3.31, 6.10)
        ctx.stroke()
        ctx.globalAlpha = 0.32 * ringOpacity
        ctx.beginPath()
        ctx.arc(point.x, point.y, 37, 0, tau)
        ctx.stroke()
      }
    })

    function paintParticles(particles: Particle[], firework: boolean) {
      if (!ctx) return
      for (let index = particles.length - 1; index >= 0; index--) {
        const particle = particles[index]
        particle.age += dt
        if (particle.age >= particle.life) {
          particles.splice(index, 1)
          continue
        }
        if (particle.age < 0) continue

        const fade = 1 - particle.age / particle.life
        const oldX = particle.x - particle.vx * dt * 1.4
        const oldY = particle.y - particle.vy * dt * 1.4
        particle.x += particle.vx * dt
        particle.y += particle.vy * dt
        particle.vx *= Math.exp(-dt * 1.55)
        particle.vy = particle.vy * Math.exp(-dt * 1.55) + (firework ? 138 : -15) * dt
        if (firework) {
          ctx.globalAlpha = fade * 0.54
          ctx.strokeStyle = particle.color
          ctx.lineWidth = 0.5 + particle.size * fade * 0.55
          ctx.beginPath()
          ctx.moveTo(oldX, oldY)
          ctx.lineTo(particle.x, particle.y)
          ctx.stroke()
        }
        ctx.globalAlpha = fade * (firework ? 1 : 0.64)
        ctx.fillStyle = particle.color
        if (firework && particle.size > 1.55) {
          sparkle(ctx, particle.x, particle.y, particle.size * (0.6 + fade))
        } else {
          circle(ctx, particle.x, particle.y, particle.size * (0.48 + fade * 0.52))
        }
      }
    }

    if (!reduced) {
      ctx.globalCompositeOperation = 'lighter'
      paintParticles(trail, false)
      paintParticles(sparks, true)
      for (let index = ripples.length - 1; index >= 0; index--) {
        const ring = ripples[index]
        ring.age += dt
        if (ring.age >= 0.66) {
          ripples.splice(index, 1)
          continue
        }
        const fade = 1 - ring.age / 0.66
        ctx.globalAlpha = fade ** 2 * 0.54
        ctx.strokeStyle = '#ffdc9b'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.arc(ring.x, ring.y, 8 + (1 - fade ** 2) * 125, 0, tau)
        ctx.stroke()
        ctx.globalAlpha = fade ** 3 * 0.90
        ctx.drawImage(glow, ring.x - 64, ring.y - 64, 128, 128)
      }
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.globalAlpha = 1
  }

  function animate(time: number) {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.033) : 0.016
    lastTime = time
    paint(time, dt)
    frame = window.requestAnimationFrame(animate)
  }

  function resize() {
    if (!ctx) return
    width = host.clientWidth
    height = host.clientHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    centerX = width * (compact.matches ? 0.5 : 0.72)
    centerY = height * (compact.matches ? 0.70 : 0.535)
    spreadX = Math.min(width * (compact.matches ? 0.42 : 0.219), height * 0.46)
    spreadY = height * (compact.matches ? 0.206 : 0.373)
    paint(performance.now(), 0)
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch' || motion.matches) return
    const bounds = host.getBoundingClientRect()
    pointer.x = event.clientX - bounds.left
    pointer.y = event.clientY - bounds.top
    pointer.active = true
    if (lastMote && Math.hypot(lastMote.x - pointer.x, lastMote.y - pointer.y) < 9) return
    lastMote = { x: pointer.x, y: pointer.y }
    if (trail.length > 100) trail.splice(0, 3)
    for (let index = 0; index < 3; index++) {
      trail.push({
        x: pointer.x + (Math.random() - 0.5) * 13,
        y: pointer.y + (Math.random() - 0.5) * 13,
        vx: (Math.random() - 0.5) * 26,
        vy: (Math.random() - 0.5) * 26,
        age: 0,
        life: 0.34 + Math.random() * 0.46,
        color: colors[index % colors.length],
        size: 0.6 + Math.random() * 1.25,
      })
    }
  }

  function onPointerLeave() {
    pointer.active = false
    lastMote = null
  }

  function onMotionChange() {
    window.cancelAnimationFrame(frame)
    lastTime = 0
    onPointerLeave()
    if (motion.matches) {
      formingSince = null
      delete host.dataset.forming
      scatterTransition = null
      delete host.dataset.morphing
      sparks.length = 0
      trail.length = 0
      ripples.length = 0
      paint(0, 0)
    } else {
      frame = window.requestAnimationFrame(animate)
    }
  }

  const observer = new ResizeObserver(resize)
  observer.observe(host)
  compact.addEventListener('change', resize)
  motion.addEventListener('change', onMotionChange)
  host.addEventListener('pointermove', onPointerMove, { passive: true })
  host.addEventListener('pointerleave', onPointerLeave)
  host.classList.add('canvas-ready')
  if (formingSince !== null) host.dataset.forming = 'true'
  resize()
  onMotionChange()

  return {
    position: (index: number) => positions[index],
    replay() {
      if (motion.matches) return
      scatterTarget = 0
      scatterTransition = null
      delete host.dataset.morphing
      formingSince = performance.now()
      host.dataset.forming = 'true'
    },
    spreadPhotos(open: boolean) {
      const target = Number(open)
      if (target === scatterTarget) return
      const now = performance.now()
      const from = scatterAt(now)
      scatterTarget = target
      formingSince = null
      delete host.dataset.forming
      if (motion.matches) {
        scatterTransition = null
        paint(now, 0)
        return
      }
      host.dataset.morphing = 'true'
      scatterTransition = { from, start: now, duration: scatterDuration * Math.max(.44, Math.abs(target - from)) }
    },
    finishIntro() {
      if (formingSince === null) return
      formingSince = null
      delete host.dataset.forming
      paint(performance.now(), 0)
    },
    burst(origin: Point) {
      if (motion.matches) return
      ripples.push({ ...origin, age: 0 })
      for (let index = 0; index < 142; index++) {
        const angle = index * 2.39996 + Math.random() * 0.32
        const speed = 46 + Math.random() ** 0.65 * 300
        sparks.push({
          ...origin,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: index < 97 ? 0 : -Math.random() * 0.19,
          life: 0.49 + Math.random() * 0.68,
          size: 0.74 + Math.random() * 2.7,
          color: index % 3 === 0 ? '#fff1c2' : colors[index % colors.length],
        })
      }
    },
    destroy() {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      compact.removeEventListener('change', resize)
      motion.removeEventListener('change', onMotionChange)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerleave', onPointerLeave)
      host.classList.remove('canvas-ready')
      delete host.dataset.forming
      delete host.dataset.morphing
      host.style.removeProperty('--scatter')
      buttons.forEach((button) => { button.style.transform = '' })
    },
  }
}
