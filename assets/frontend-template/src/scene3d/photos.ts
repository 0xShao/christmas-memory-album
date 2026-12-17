import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { randomGenerator, starAnchors } from '../tree'
import { flyPhoto, type Flight } from './choreography'
import { canopyRadius, crownY, treeBottom, treeTop } from './treeVisual'

const frameWidth = .59
const frameHeight = .74
const angleStep = Math.PI * (3 - Math.sqrt(5))

type TextureEntry = { texture: THREE.Texture | null; subscribed: boolean }
type PhotoFrame = {
  width: number
  height: number
  time: number
  intro: number
  spread: number
  reduced: boolean
  playerOpen: boolean
  flight: Flight
  dance: { phase: number; intensity: number; accent: number }
}

function photoTextures(edge: number, onReady: (url: string, texture: THREE.Texture) => void) {
  const cache = new Map<string, TextureEntry>()
  const queue: string[] = []
  let jobs = 0
  let disposed = false

  function pump() {
    while (!disposed && jobs < 4 && queue.length) {
      const url = queue.shift()!
      const entry = cache.get(url)
      if (!entry?.subscribed) continue
      jobs++
      const image = new Image()
      image.decoding = 'async'
      image.src = url
      void image.decode().then(() => {
        if (disposed || cache.get(url) !== entry || !image.naturalWidth || !image.naturalHeight) return
        const thumb = document.createElement('canvas')
        thumb.width = edge
        thumb.height = Math.round(edge * 1.16)
        const ctx = thumb.getContext('2d')
        if (!ctx) return
        const scale = Math.max(thumb.width / image.naturalWidth, thumb.height / image.naturalHeight)
        const w = image.naturalWidth * scale
        const h = image.naturalHeight * scale
        ctx.drawImage(image, (thumb.width - w) / 2, (thumb.height - h) / 2, w, h)
        const texture = new THREE.CanvasTexture(thumb)
        texture.colorSpace = THREE.SRGBColorSpace
        entry.texture = texture
        onReady(url, texture)
      }).catch(() => undefined).finally(() => {
        jobs--
        pump()
      })
    }
  }

  return {
    update(urls: string[]) {
      const needed = new Set(urls.filter(Boolean))
      for (const [url, entry] of cache) {
        if (needed.has(url)) continue
        entry.subscribed = false
        entry.texture?.dispose()
        cache.delete(url)
      }
      for (const url of needed) {
        if (cache.has(url)) continue
        cache.set(url, { texture: null, subscribed: true })
        queue.push(url)
      }
      pump()
    },
    get(url: string) { return cache.get(url)?.texture ?? null },
    dispose() {
      disposed = true
      queue.length = 0
      for (const entry of cache.values()) entry.texture?.dispose()
      cache.clear()
    },
  }
}

const random = randomGenerator(9682)
const gallerySlots = [5, 6, 5, 6, 5, 5].flatMap((count, row) =>
  Array.from({ length: count }, (_, column) => ({
    x: (column + (6 - count) / 2) / 5 + (random() - .5) * .025,
    y: row / 5 + (random() - .5) * .036,
    depth: random(),
  })),
)

function addTrails(scene: THREE.Scene, halo: THREE.Texture, count: number, mobile: boolean) {
  const length = mobile ? 10 : 16
  const positions = new Float32Array(count * length * 3)
  const colors = new Float32Array(positions.length)
  for (let index = 0; index < count * length; index++) {
    const brightness = (1 - index % length / length) ** 1.5
    colors.set([brightness, brightness * .62, brightness * .25], index * 3)
  }
  const geometry = new THREE.BufferGeometry()
  const vertices = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', vertices)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const material = new THREE.PointsMaterial({
    map: halo, size: mobile ? .45 : .33, transparent: true, depthWrite: false,
    vertexColors: true, blending: THREE.AdditiveBlending, toneMapped: false,
  })
  const sparks = new THREE.Points(geometry, material)
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  let lastSample = -1

  return (photos: { group: THREE.Group }[], time: number, amount: number) => {
    sparks.visible = amount > .025
    if (!sparks.visible) {
      lastSample = -1
      return
    }
    material.opacity = amount
    if (time - lastSample < .024) return
    const restart = lastSample < 0 || time - lastSample > .25
    for (let index = 0; index < photos.length; index++) {
      const start = index * length * 3
      const end = start + length * 3
      if (!restart) positions.copyWithin(start + 3, start, end - 3)
      photos[index].group.position.toArray(positions, start)
      if (restart) {
        for (let i = start + 3; i < end; i += 3) positions.copyWithin(i, start, start + 3)
      }
    }
    vertices.needsUpdate = true
    lastSample = time
  }
}

export function addPhotoOrnaments(scene: THREE.Scene, buttons: HTMLButtonElement[], mobile: boolean, halo: THREE.Texture, invalidate: () => void) {
  const updateTrails = addTrails(scene, halo, buttons.length, mobile)
  const frame = new THREE.BoxGeometry(frameWidth, frameHeight, .056)
  const paper = new THREE.MeshStandardMaterial({
    color: '#e7bd7c', emissive: '#a65620', emissiveIntensity: .15, metalness: .41, roughness: .38,
  })
  // One draw per photo, with a readable print on both sides of the gold frame.
  const print = new THREE.PlaneGeometry(.505, .585).translate(0, .032, .031)
  const glass = mergeGeometries([print, print.clone().rotateY(Math.PI)])
  const hookModel = new THREE.TorusGeometry(.047, .014, 5, 10)
  hookModel.translate(0, .402, 0)
  const frames = new THREE.InstancedMesh(frame, paper, buttons.length)
  const hooks = new THREE.InstancedMesh(hookModel, paper, buttons.length)
  for (const mesh of [frames, hooks]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  const up = new THREE.Vector3(0, 1, 0)
  const projection = new THREE.Vector3()
  const ray = new THREE.Vector3()
  const target = new THREE.Vector3()
  const position = new THREE.Vector3()
  const viewDirection = new THREE.Vector3()
  const moving = new THREE.Vector3()

  const ornaments = buttons.map((button, index) => {
    const material = new THREE.MeshBasicMaterial({ color: '#76522d', toneMapped: false })
    const face = new THREE.Mesh(glass, material)
    const group = new THREE.Group()
    group.add(face)
    const y = index === 0 ? crownY : THREE.MathUtils.clamp(-starAnchors[index].y * 3.82 + .12, treeBottom + .37, treeTop - .38)
    const angle = index * angleStep + .79
    const radius = canopyRadius(y) + .22 + (index % 3) * .088
    const slot = gallerySlots[(index * 13 + 9) % gallerySlots.length]
    const tree = index === 0
      ? new THREE.Vector3(0, crownY, 0)
      : new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    scene.add(group)
    return { button, group, material, tree, angle, slot, index, url: '', screen: { x: 0, y: 0 }, zOrder: -1 }
  })

  function setTexture(ornament: (typeof ornaments)[number], texture: THREE.Texture | null) {
    if (ornament.material.map === texture) return
    ornament.material.map = texture
    ornament.material.color.set(texture ? '#fff5dd' : '#76522d')
    ornament.material.needsUpdate = true
  }

  const textures = photoTextures(mobile ? 112 : 176, (url, texture) => {
    for (const ornament of ornaments) if (ornament.url === url) setTexture(ornament, texture)
    invalidate()
  })

  return {
    sources(urls: string[]) {
      for (const [index, ornament] of ornaments.entries()) {
        ornament.url = urls[index] ?? ''
        setTexture(ornament, textures.get(ornament.url))
      }
      textures.update(urls)
    },
    position(index: number) { return ornaments[index].screen },
    update(camera: THREE.PerspectiveCamera, state: PhotoFrame) {
      const { width, height, time, intro, spread, reduced, playerOpen, dance, flight } = state
      camera.getWorldDirection(viewDirection)
      const compact = width <= 760
      const compactPlayer = compact && playerOpen
      const galleryTop = compactPlayer ? Math.max(.578, 384 / height) : compact ? .518 : .175
      const galleryHeight = compactPlayer ? .878 - galleryTop : compact ? .341 : .653
      const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const arc = reduced ? 0 : Math.sin(spread * Math.PI)
      let visibleCount = 0
      for (const ornament of ornaments) {
        const { button, group, tree, angle, slot, index } = ornament
        const screenX = (compact ? .092 : .477) + slot.x * (compact ? .816 : .469)
        const screenY = galleryTop + slot.y * galleryHeight
        const depth = 10.4 + slot.depth * 6.3
        ray.set(screenX * 2 - 1, 1 - screenY * 2, 0).unproject(camera).sub(camera.position)
        target.copy(camera.position).addScaledVector(ray, depth / ray.dot(viewDirection))

        const sway = Math.sin(dance.phase + angle * .67) * dance.intensity
        const lift = dance.accent * (.68 + .32 * Math.sin(dance.phase + index * .38))
        position.copy(tree)
        if (!reduced && index !== 0) {
          const drift = Math.sin(time * .88 + angle)
          position.x += Math.cos(angle) * (drift * .096 + lift * .34)
          position.z += Math.sin(angle) * (drift * .096 + lift * .34)
          position.y += drift * .115 + sway * .147 + lift * .20
        }
        if (intro < 1) {
          const distance = (1 - intro) * (1.25 + slot.depth * 4.8)
          const phase = intro * 5.2 + angle
          moving.set(Math.cos(phase) * distance, (slot.y - .5) * (1 - intro) * 6, Math.sin(phase) * distance)
          position.multiplyScalar(intro).add(moving)
        }
        const flying = flight.amount > .001 ? flyPhoto(position, index, flight) * (1 - spread) : 0
        position.lerp(target, spread)
        position.y += (sway * .048 + lift * .073) * spread
        position.x += Math.cos(angle) * arc * .58
        position.z += Math.sin(angle) * arc * .69
        group.position.copy(position)
        group.quaternion.copy(camera.quaternion)
        const free = 1 - flight.stillness * flying
        group.rotateOnWorldAxis(up, (Math.sin(angle) * .33 * (1 - spread * .55) + sway * .13 + lift * .09) * free)
        const bank = Math.sin(flight.spin + angle) * flying * .30
        group.rotateZ((Math.sin(angle * 1.8) * (.16 + spread * .06) + arc * Math.sin(angle) * .22 + sway * .12 + bank) * free)
        const turn = flight.turns[index]
        if (turn) group.rotateY(Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - spread) * flight.motion)

        const pixels = compact ? Math.min(35, width * .084, galleryHeight * height / 6.9) : Math.min(66, width * .048)
        const galleryScale = pixels * (2 * depth * tangent) / (height * frameWidth)
        const naturalScale = .76 + (index % 4) * .066 + flying * (.27 - .20 * flight.heart - .08 * flight.leap)
        group.scale.setScalar(THREE.MathUtils.lerp(naturalScale, galleryScale, spread) * (.22 + .78 * intro) * (1 + lift * .13))
        group.visible = index !== 0 || spread > .09 || flying > .12
        if (group.visible) {
          group.updateMatrix()
          frames.setMatrixAt(visibleCount, group.matrix)
          hooks.setMatrixAt(visibleCount, group.matrix)
          visibleCount++
        }

        projection.copy(group.position).project(camera)
        const x = (projection.x + 1) * width / 2
        const y = (1 - projection.y) * height / 2
        if (Math.abs(x - ornament.screen.x) > .08 || Math.abs(y - ornament.screen.y) > .08) {
          ornament.screen = { x, y }
          button.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%)`
        }
        const order = Math.round((1 - projection.z) * 1800)
        if (order !== ornament.zOrder) {
          ornament.zOrder = order
          button.style.zIndex = String(order)
        }
      }
      for (const mesh of [frames, hooks]) {
        mesh.count = visibleCount
        mesh.instanceMatrix.needsUpdate = true
      }
      updateTrails(ornaments, time, flight.amount * (1 - spread) * (1 - .91 * flight.stillness))
    },
    dispose() {
      textures.dispose()
      for (const { button } of ornaments) {
        button.style.transform = ''
        button.style.zIndex = ''
      }
    },
  }
}
