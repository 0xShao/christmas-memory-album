import * as THREE from 'three'
import { randomGenerator } from '../tree'
import type { Flight } from './choreography'
import { addSanta, trackPoint } from './santa'

export const treeBottom = -3.95
export const treeTop = 4.05
export const crownY = 4.38
export const maxTreeParticles = 7800

const tau = Math.PI * 2

export function canopyRadius(y: number) {
  const height = THREE.MathUtils.clamp((y - treeBottom) / (treeTop - treeBottom), 0, 1)
  const tier = 1 - (height * 7.7) % 1
  return .11 + 3.24 * (1 - height) ** 1.13 * (.76 + .24 * tier)
}

const vertexShader = `
  uniform float uTime;
  uniform float uIntro;
  uniform float uSpread;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform vec2 uViewport;
  uniform float uAttraction;
  uniform float uBeat;
  uniform float uFlight;
  uniform vec3 uPath[32];
  uniform float uHeart;
  uniform float uEnergy;
  uniform float uReturnLight;
  attribute vec3 aLoose;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vLight;

  vec2 rotate(vec2 point, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec2(c * point.x - s * point.y, s * point.x + c * point.y);
  }

  void main() {
    vec3 from = aLoose;
    from.xz = rotate(from.xz, uIntro * 5.8);
    vec3 away = aLoose * vec3(1.42, 1.03, 1.46);
    away.xz = rotate(away.xz, uSpread * 1.7 + aPhase * .29);
    vec3 p = mix(mix(from, position, uIntro), away, uSpread);
    if (uFlight > 0.001) {
      float track = fract(aPhase / 6.2831853 + uTime * .013) * 32.0;
      int i = int(track);
      vec3 start = uPath[i];
      vec3 end = uPath[(i + 1) % 32];
      float connected = 1.0 - smoothstep(1.55, 2.55, distance(start, end));
      vec3 path = mix(start, end, connected * fract(track));
      float dust = mix(.04, .23, pow(fract(aPhase * 175.0), 3.0)) * (1.0 - .48 * uHeart);
      path += aLoose * dust * (.88 + uEnergy * .28);
      path -= vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) * .46;
      p = mix(p, path, uFlight);
    }
    p.y += sin(uTime * 1.13 + aPhase) * (.017 + .067 * uSpread);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    vec2 delta = uPointer - gl_Position.xy / gl_Position.w;
    float pull = 1.0 - smoothstep(0.0, 132.0, length(delta * uViewport * 0.5));
    gl_Position.xy += delta * gl_Position.w * pull * uAttraction * 0.52;
    float distanceScale = 19.0 / max(8.0, -view.z);
    float twinkle = .5 + .5 * sin(uTime * 1.76 + aPhase);
    float sweepHeight = (1.0 - uFlight) * 9.0 - 4.5;
    float sweep = uReturnLight * (1.0 - smoothstep(0.0, 0.95, abs(position.y - sweepHeight)));
    gl_PointSize = clamp(aSize * uPixelRatio * distanceScale * (1.0 + uBeat * .26 + sweep * .85), 1.1, 28.0);
    vColor = mix(aColor, vec3(.47, .53, 1.0), uSpread * .32);
    vColor = mix(vColor, vec3(1.0, .32, .26), uHeart * uFlight * .52);
    vLight = (.58 + .58 * twinkle + uBeat * .26 + pull * uAttraction + sweep * .8) * clamp(1.39 + view.z * .025, .60, 1.0);
  }
`

const fragmentShader = `
  varying vec3 vColor;
  varying float vLight;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * 12.0);
    float halo = exp(-r * r * 3.7) * .49;
    float rays = exp(-min(abs(p.x), abs(p.y)) * 32.0) * (1.0 - r);
    gl_FragColor = vec4(vColor * (.88 + .48 * core), (core + halo + rays * .34) * vLight * (1.0 - smoothstep(.81, 1.0, r)));
    #include <colorspace_fragment>
  }
`

function treeParticles() {
  const random = randomGenerator(59163)
  const positions = new Float32Array(maxTreeParticles * 3)
  const loose = new Float32Array(positions.length)
  const colors = new Float32Array(positions.length)
  const sizes = new Float32Array(maxTreeParticles)
  const phases = new Float32Array(maxTreeParticles)
  const palette = ['#ffe8a9', '#ffd681', '#f4ad46', '#c47630', '#fff3d2'].map((hex) => new THREE.Color(hex))

  for (let index = 0; index < maxTreeParticles; index++) {
    const height = random() ** 1.3
    const y = THREE.MathUtils.lerp(treeBottom, treeTop, height)
    const angle = random() * tau
    const branch = .88 + .12 * Math.cos(angle * 9 + height * 39)
    const surface = .43 + .57 * random() ** .52
    const radius = canopyRadius(y) * surface * branch
    const i = index * 3
    positions.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i)

    const cloudRadius = 1.75 + 4.65 * Math.sqrt(random())
    const cloudAngle = angle + height * 3.2
    loose.set([Math.cos(cloudAngle) * cloudRadius, (random() - .5) * 8.8, Math.sin(cloudAngle) * cloudRadius], i)
    const color = palette[Math.floor(random() * palette.length)]
    colors.set([color.r, color.g, color.b], i)
    sizes[index] = 1.55 + random() ** 4 * 8.6 + (index % 119 === 0 ? 9.5 : 0)
    phases[index] = random() * tau
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aLoose', new THREE.BufferAttribute(loose, 3))
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uIntro: { value: 0 }, uSpread: { value: 0 }, uPixelRatio: { value: 1 },
      uPointer: { value: new THREE.Vector2() }, uViewport: { value: new THREE.Vector2() },
      uAttraction: { value: 0 }, uBeat: { value: 0 },
      uFlight: { value: 0 }, uPath: { value: [] }, uHeart: { value: 0 }, uEnergy: { value: 0 },
      uReturnLight: { value: 0 },
    },
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 1
  return points
}

function spiral() {
  const spine: THREE.Vector3[] = []
  const inside: THREE.Vector3[] = []
  const deckPositions: number[] = []
  const triangles: number[] = []
  for (let index = 0; index <= 290; index++) {
    const t = index / 290
    const width = .242 * (1 - .88 * THREE.MathUtils.smoothstep(t, .77, 1))
    const outer = trackPoint(t, new THREE.Vector3(), width)
    const inner = trackPoint(t, new THREE.Vector3(), -width)
    spine.push(outer)
    inside.push(inner)
    deckPositions.push(outer.x, outer.y, outer.z, inner.x, inner.y, inner.z, outer.x, outer.y - .073, outer.z)
    const j = index * 3
    if (index) triangles.push(j - 3, j - 2, j, j - 2, j + 1, j, j - 3, j, j - 1, j - 1, j, j + 2)
  }

  const curve = new THREE.CatmullRomCurve3(spine)
  const groups = new THREE.Group()
  const surface = new THREE.BufferGeometry()
  surface.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3))
  surface.setIndex(triangles)
  surface.computeVertexNormals()
  const deck = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    color: '#b11b25', emissive: '#580b09', metalness: .29, roughness: .55,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  }))
  deck.renderOrder = -1
  const filament = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 290, .022, 5, false),
    new THREE.MeshBasicMaterial({ color: '#ffdd8b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  const glow = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 220, .085, 4, false),
    new THREE.MeshBasicMaterial({ color: '#ffae42', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  const beads = curve.getSpacedPoints(192)
  const beadGeometry = new THREE.BufferGeometry().setFromPoints(beads)
  beadGeometry.setAttribute('aProgress', new THREE.Float32BufferAttribute(beads.map((_, index) => index / (beads.length - 1)), 1))
  const glints = new THREE.Points(beadGeometry, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLight: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: `
      uniform float uTime;
      uniform float uLight;
      uniform float uPixelRatio;
      attribute float aProgress;
      varying vec3 vColor;
      varying float vLight;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        float wave = pow(0.5 + 0.5 * cos(aProgress * 32.0 - uTime * 4.1), 7.0);
        vColor = vec3(1.0, 0.64 + wave * 0.30, 0.30 + wave * 0.45);
        vLight = (0.22 + wave * 0.78) * uLight;
        gl_Position = projectionMatrix * view;
        gl_PointSize = uPixelRatio * (2.8 + wave * 9.0) * 15.0 / max(7.0, -view.z);
      }
    `,
    fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  const innerRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inside), 290, .016, 4, false), filament.material,
  )
  groups.add(deck, innerRail, glow, filament, glints)
  return { groups, deck, filament, glow, glints }
}

function crownStar() {
  const shape = new THREE.Shape()
  for (let index = 0; index < 10; index++) {
    const angle = Math.PI / 2 + index * Math.PI / 5
    const radius = index % 2 ? .25 : .61
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (index === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: .13, bevelEnabled: true, bevelSegments: 2, bevelSize: .055, bevelThickness: .045, steps: 1,
  })
  geometry.translate(0, 0, -.065)
  const material = new THREE.MeshStandardMaterial({
    color: '#ffdc8a', emissive: '#ffb34d', emissiveIntensity: .72, roughness: .25, metalness: .58,
  })
  const star = new THREE.Mesh(geometry, material)
  star.position.y = crownY
  return star
}

function haloTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255,255,255,.86)')
    gradient.addColorStop(.16, 'rgba(255,255,255,.47)')
    gradient.addColorStop(.48, 'rgba(255,255,255,.14)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(canvas)
}

function driftingLights(halo: THREE.Texture, color: string, count: number, size: number, reach: number, seed: number) {
  const random = randomGenerator(seed)
  const positions: number[] = []
  for (let index = 0; index < count; index++) {
    const angle = random() * tau
    const distance = 4.3 + random() * reach
    positions.push(Math.cos(angle) * distance, (random() - .49) * 13, Math.sin(angle) * distance)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    map: halo, size, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
}

function horizon(halo: THREE.Texture) {
  const random = randomGenerator(9744)
  const positions: number[] = []
  for (let index = 0; index < 760; index++) {
    const angle = random() * tau
    const radius = 16 + random() * 25
    positions.push(Math.cos(angle) * radius, (random() - .35) * 35, Math.sin(angle) * radius)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const stars = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: halo, color: '#b7c8fb', size: .088, transparent: true, opacity: .72, depthWrite: false,
  }))

  const rings = new THREE.Group()
  for (const [radius, color, opacity] of [[3.32, '#a6753c', .39], [4.18, '#496493', .26], [4.86, '#465b8b', .14]] as const) {
    const vertices: THREE.Vector3[] = []
    for (let index = 0; index < 100; index++) {
      const angle = tau * index / 100
      vertices.push(new THREE.Vector3(Math.cos(angle) * radius, treeBottom - .18, Math.sin(angle) * radius))
    }
    rings.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(vertices),
      new THREE.LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false }),
    ))
  }
  return { stars, rings }
}

export function addTreeVisuals(scene: THREE.Scene) {
  const particles = treeParticles()
  const ribbons = spiral()
  const star = crownStar()
  const halo = haloTexture()
  const santa = addSanta(scene, halo)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo, color: '#ffce7c', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  glow.position.copy(star.position)
  glow.renderOrder = 1
  const shimmer = driftingLights(halo, '#ffe0a6', 168, .24, 8.2, 307)
  const bokeh = driftingLights(halo, '#a7a6ff', 68, .56, 13.5, 219)
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({
      map: halo, color: '#ff9d4b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  )
  pool.rotation.x = -Math.PI / 2
  pool.position.y = treeBottom - .17
  const { stars, rings } = horizon(halo)

  const fill = new THREE.HemisphereLight('#b7ceff', '#5c3919', 1.45)
  const key = new THREE.DirectionalLight('#fff0d8', 2.65)
  key.position.set(4, 8, 6)
  const rim = new THREE.DirectionalLight('#708cff', 1.65)
  rim.position.set(-6, 2, -6)
  scene.add(stars, rings, pool, shimmer, bokeh, particles, ribbons.groups, star, glow, fill, key, rim)

  return {
    halo,
    pointer(x: number, y: number, width: number, height: number, attraction: number) {
      particles.material.uniforms.uPointer.value.set(x * 2 / width - 1, 1 - y * 2 / height)
      particles.material.uniforms.uViewport.value.set(width, height)
      particles.material.uniforms.uAttraction.value = attraction
    },
    quality(count: number, pixelRatio: number) {
      particles.geometry.setDrawRange(0, count)
      particles.material.uniforms.uPixelRatio.value = pixelRatio
      ribbons.glints.material.uniforms.uPixelRatio.value = pixelRatio
      shimmer.geometry.setDrawRange(0, count >= 5000 ? 168 : 102)
      bokeh.geometry.setDrawRange(0, count >= 5000 ? 68 : 42)
    },
    update(time: number, intro: number, spread: number, beat: number, flight: Flight, camera: THREE.Camera) {
      const airborne = flight.amount * (1 - spread)
      const coherent = intro ** 2 * (1 - spread) * (1 - airborne)
      particles.material.uniforms.uFlight.value = airborne
      particles.material.uniforms.uPath.value = flight.path
      particles.material.uniforms.uHeart.value = flight.heart
      particles.material.uniforms.uEnergy.value = flight.energy
      particles.material.uniforms.uReturnLight.value = flight.returnLight * (1 - spread)
      particles.material.uniforms.uTime.value = time
      particles.material.uniforms.uBeat.value = beat
      particles.material.uniforms.uIntro.value = intro
      particles.material.uniforms.uSpread.value = spread
      const ride = santa(time, THREE.MathUtils.smoothstep(intro, .64, .99) * (1 - spread), beat, flight, camera)
      ribbons.deck.material.opacity = .92 * coherent
      ribbons.filament.material.opacity = (.86 + beat * .13) * coherent
      ribbons.glow.material.opacity = (.25 + beat * .17) * coherent
      ribbons.glints.material.uniforms.uTime.value = time
      ribbons.glints.material.uniforms.uLight.value = coherent * (.76 + beat * .22)
      ribbons.groups.visible = coherent > .01
      star.visible = coherent > .05
      const crownFlash = flight.returnLight * (1 - airborne)
      star.scale.setScalar((.45 + .55 * coherent + .22 * crownFlash) * (1 - airborne))
      star.rotation.set(0, .24 + time * .11, 0)
      if (flight.summit > 0) star.quaternion.slerp(camera.quaternion, flight.summit)
      glow.scale.setScalar(3.7 + crownFlash * 2.6)
      glow.material.opacity = coherent * (.78 + Math.sin(time * 1.6) * .08 + beat * .1 + crownFlash * .2 + flight.summit * (1 - flight.descent) * .32)
      pool.material.opacity = coherent * (.34 + beat * .15)
      shimmer.material.opacity = .42 + spread * .1 + beat * .2
      shimmer.rotation.y = time * .023
      shimmer.position.y = Math.sin(time * .38) * .65
      bokeh.material.opacity = .41 + spread * .14
      bokeh.rotation.y = -time * .011
      bokeh.position.y = Math.sin(time * .27 + .5) * .78
      rings.visible = spread < .96 && airborne < .95
      for (const ring of rings.children as THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>[]) {
        ring.material.opacity = (ring.material.color.r > .2 ? .28 : .18) * (1 - spread) * (1 - airborne)
      }
      return ride
    },
  }
}
