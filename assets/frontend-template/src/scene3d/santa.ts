import * as T from 'three'
import type { Flight } from './choreography'

const tau = 2 * Math.PI
const { lerp } = T.MathUtils
const red = '#ea1029', wine = '#870923', ivory = '#fff5df', gold = '#ffb22e'
const leather = '#201929', chrome = '#ccd1df', skin = '#ffad78', lens = '#153753'
type XYZ = [number, number, number]

// Both rails, the deck and the vehicle use the same continuous helix.
export function trackPoint(t: number, out: T.Vector3, side = 0) {
  const a = t * tau * 3.32 + 2.05
  const r = .40 + 3.39 * (1 - t) ** 1.06 + side
  return out.set(Math.cos(a) * r, -3.67 + t * 7.35, Math.sin(a) * r)
}

// Bake each moving part into one vertex-coloured mesh, including the small trim.
class Toy {
  private points: number[] = []
  private colors: number[] = []
  private normals: number[] = []

  add(geometry: T.BufferGeometry, color: string, center: XYZ = [0, 0, 0], rotation: XYZ = [0, 0, 0]) {
    const c = new T.Color(color)
    geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...center)
    const v = geometry.getAttribute('position')
    const n = geometry.getAttribute('normal')
    const index = geometry.index
    for (let j = 0; j < (index?.count ?? v.count); j++) {
      const i = index ? index.getX(j) : j
      this.points.push(v.getX(i), v.getY(i), v.getZ(i))
      this.colors.push(c.r, c.g, c.b)
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i))
    }
    geometry.dispose()
  }
  ball(color: string, p: XYZ, r: XYZ, tilt = 0) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(...r), color, p, [0, 0, tilt])
  }
  box(color: string, p: XYZ, size: XYZ, tilt = 0) {
    this.add(new T.BoxGeometry(...size), color, p, [0, 0, tilt])
  }
  rod(color: string, a: XYZ, b: XYZ, radius: number, end = radius) {
    const begin = new T.Vector3(...a)
    const axis = new T.Vector3(...b).sub(begin)
    const g = new T.CylinderGeometry(end, radius, axis.length(), 10)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
    this.add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  mesh(material: T.Material) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    return new T.Mesh(geometry, material)
  }
}

function jacket(material: T.Material) {
  const m = new Toy()
  m.ball(red, [0, .29, 0], [.315, .378, .293])
  m.ball(ivory, [0, .071, 0], [.286, .086, .277])
  m.ball(leather, [.012, .221, 0], [.321, .103, .303])
  m.box(gold, [.323, .218, 0], [.046, .108, .146])
  m.box(leather, [.347, .218, 0], [.01, .06, .089])
  // Parcel strapped to his back, with a gilt cross-ribbon and bow.
  m.box('#08796b', [-.332, .38, 0], [.23, .39, .38], .12)
  m.box(gold, [-.332, .38, 0], [.244, .405, .057], .12)
  m.box(gold, [-.332, .38, 0], [.24, .065, .392], .12)
  for (const side of [-1, 1]) {
    m.ball(gold, [-.36, .586, side * .066], [.054, .046, .079])
    m.ball(ivory, [.027, .65, side * .185], [.14, .161, .098])
  }
  m.ball(skin, [.102, .72, 0], [.243, .245, .246])
  m.ball(ivory, [.227, .55, 0], [.23, .242, .251], -.34)
  for (let i = -2; i <= 2; i++) {
    m.ball(ivory, [.321, .487 + Math.abs(i) * .038, i * .085], [.105, .123, .085], -.23)
  }
  for (const s of [-1, 1]) {
    m.ball(gold, [.278, .771, s * .13], [.111, .105, .126])
    m.ball(lens, [.301, .779, s * .137], [.105, .083, .113])
    m.ball('#d9f6ff', [.379, .811, s * .181], [.026, .023, .026])
    m.ball('#fffdf6', [.376, .623, s * .081], [.089, .052, .109], -.13)
  }
  m.ball('#ff935f', [.407, .688, 0], [.083, .069, .074])
  m.ball(red, [.073, .913, 0], [.28, .225, .269])
  m.rod(red, [.067, 1.009, 0], [-.202, 1.167, .008], .208, .112)
  m.rod(red, [-.166, 1.154, .008], [-.356, 1.076, .012], .123, .036)
  m.ball(ivory, [-.377, 1.04, .012], [.103, .108, .101])
  m.ball(ivory, [.076, .889, 0], [.31, .089, .296], -.045)
  return m.mesh(material)
}

type Ride = 'ski' | 'bike' | 'chute'
function limbs(mode: Ride, material: T.Material) {
  const m = new Toy()
  const bike = mode === 'bike', chute = mode === 'chute'
  for (const s of [-1, 1]) {
    const z = s * .171
    const knee: XYZ = [bike ? .251 : .112, -.114, z]
    const foot: XYZ = [bike ? .126 : chute ? .233 : -.065, bike ? -.251 : -.358, z]
    m.rod(red, [0, .062, z * .7], knee, .117, .112)
    m.ball(red, knee, [.111, .111, .111])
    m.rod(wine, knee, foot, .107, .085)
    m.ball(ivory, [foot[0], foot[1] + .072, z], [.11, .065, .113])
    m.ball(leather, foot, [.144, .101, .108])
    m.ball(leather, [foot[0] + .08, foot[1] - .028, z], [.14, .075, .108])
    const elbow: XYZ = [bike ? .22 : -.085, chute ? .534 : .349, s * .313]
    const wrist: XYZ = [bike ? .492 : chute ? .067 : .183, chute ? .77 : bike ? .386 : .285, s * (chute ? .422 : .324)]
    m.rod(red, [0, .48, s * .171], elbow, .123, .095)
    m.ball(red, elbow, [.102, .104, .099])
    m.rod(red, elbow, wrist, .098, .076)
    m.ball(ivory, wrist, [.09, .087, .091])
    const hand: XYZ = [wrist[0] + (chute ? .012 : .078), wrist[1] + (chute ? .075 : 0), wrist[2]]
    m.ball(leather, hand, [.092, .083, .084])
    if (mode === 'ski') {
      m.rod(gold, hand, [-.507, -.461, s * .38], .014)
      m.ball(red, [-.46, -.412, s * .375], [.052, .022, .052])
    }
    if (bike) m.rod(chrome, hand, [.55, .318, 0], .019)
  }
  return m.mesh(material)
}

function skis(material: T.Material) {
  const m = new Toy()
  for (const z of [-.171, .171]) {
    m.box(red, [0, .046, z], [1.56, .064, .113])
    m.box(gold, [0, .077, z], [1.56, .021, .119])
    m.box(gold, [.856, .099, z], [.209, .05, .116], .52)
    m.ball(gold, [.942, .153, z], [.051, .038, .061])
    m.box(leather, [-.041, .112, z], [.37, .077, .101])
  }
  return m.mesh(material)
}

function motorcycle(material: T.Material) {
  const m = new Toy()
  for (const x of [-.566, .565]) {
    m.add(new T.TorusGeometry(.205, .069, 8, 24), leather, [x, .276, 0])
    m.add(new T.TorusGeometry(.155, .026, 6, 24), gold, [x, .276, 0])
    for (let j = 0; j < 4; j++) m.box(chrome, [x, .276, 0], [.294, .016, .033], j * Math.PI / 4)
    m.rod(chrome, [x, .276, -.10], [x, .276, .1], .073)
  }
  for (const s of [-1, 1]) {
    m.rod(chrome, [.565, .276, s * .085], [.375, .887, s * .085], .028)
    m.rod(red, [-.566, .276, s * .083], [.28, .43, s * .083], .04)
    m.rod(chrome, [-.764, .343, s * .154], [-.093, .249, s * .154], .048)
    m.rod(gold, [-.285, .57, s * .11], [-.54, .28, s * .11], .024)
  }
  m.ball(wine, [-.511, .543, 0], [.3, .076, .145])
  m.box(leather, [-.183, .589, 0], [.622, .11, .29])
  m.ball(chrome, [.032, .405, 0], [.224, .18, .16])
  m.ball(red, [.194, .631, 0], [.261, .151, .193], .26)
  m.rod(leather, [.449, .731, 0], [.603, .757, 0], .116)
  m.ball('#fff0ac', [.603, .76, 0], [.052, .099, .096])
  m.box(gold, [-.762, .556, 0], [.077, .063, .162])
  return m.mesh(material)
}

function parachute(material: T.Material) {
  const m = new Toy()
  // Stitched radial gores with scalloped hems, supported by individual lines.
  for (let i = 0; i < 12; i++) {
    const az = tau * i / 12
    const cloth = new T.SphereGeometry(1, 5, 7, az, tau / 12, 0, 1.44)
    const pos = cloth.getAttribute('position')
    for (let j = 0; j < pos.count; j++) {
      const bulge = Math.sin((j % 6) / 5 * Math.PI) * .087
      pos.setXYZ(j, pos.getX(j) * (1.14 + bulge), 1.87 + pos.getY(j) * .75 - bulge, pos.getZ(j) * (.99 + bulge))
    }
    cloth.computeVertexNormals()
    m.add(cloth, i % 2 ? ivory : red)
    const x = -Math.cos(az), z = Math.sin(az)
    const hem: XYZ = [x * 1.13, 1.97, z * .98]
    m.rod('#ffe1a4', hem, [x * .18, .76, z * .396], .009)
    m.ball(gold, hem, [.036, .034, .036])
  }
  m.ball(gold, [0, 2.62, 0], [.095, .064, .095])
  return m.mesh(material)
}

export function addSanta(scene: T.Scene, halo: T.Texture) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .49, metalness: .08 })
  const root = new T.Group()
  // The last stretch of gold rail follows the skis or tyres into free flight.
  const wake = new T.Group()
  const rail = new T.CatmullRomCurve3([
    new T.Vector3(-2.15, .34, -.32), new T.Vector3(-1.55, .071, -.15), new T.Vector3(-.62, 0, 0),
    new T.Vector3(.5, 0, 0), new T.Vector3(1.23, .08, -.11),
  ])
  const goldLine = new T.MeshBasicMaterial({ color: '#ffd88a', transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  const edge = new T.TubeGeometry(rail, 28, .018, 5, false)
  for (const z of [-.147, .147]) {
    const strand = new T.Mesh(edge, goldLine)
    strand.position.z = z
    wake.add(strand)
  }
  const snow = new T.Points(new T.BufferGeometry().setFromPoints(rail.getSpacedPoints(40)),
    new T.PointsMaterial({ size: .198, map: halo, color: '#ffce71', transparent: true, depthWrite: false, blending: T.AdditiveBlending }))
  wake.add(snow)
  root.add(wake)
  const rider = new T.Group()
  const body = jacket(material)
  const gear = { ski: skis(material), bike: motorcycle(material), chute: parachute(material) }
  const poses = { ski: limbs('ski', material), bike: limbs('bike', material), chute: limbs('chute', material) }
  rider.add(body, poses.ski, poses.bike, poses.chute, gear.chute)
  root.add(rider, gear.bike, gear.ski)
  const glow = new T.Sprite(new T.SpriteMaterial({ map: halo, color: '#ffb34e', blending: T.AdditiveBlending, transparent: true, depthWrite: false }))
  glow.position.set(0, .56, 0)
  glow.scale.setScalar(2.35)
  root.add(glow)
  scene.add(root)
  const along = new T.Vector3(), up = new T.Vector3(), across = new T.Vector3()
  const aim = new T.Vector3(), orientation = new T.Quaternion(), basis = new T.Matrix4()
  const heading = new T.Euler()
  let clock = 0, last = -1
  let mode: Ride = 'ski'
  let scale = 1
  return (time: number, visibility: number, beat: number, flight: Flight, camera: T.Camera) => {
    const dt = last < 0 ? 0 : Math.max(0, Math.min(.065, time - last))
    last = time
    const air = flight.amount
    const heart = flight.heart * air
    const speed = lerp(1.38, flight.tempo * (.74 + flight.energy * .34 + beat * .14), flight.motion)
    if (visibility > .98) clock = (clock + dt * speed) % 64
    const ski = clock < 22
    const bike = clock >= 22 && clock < 48
    const fall = Math.max(0, (clock - 48) / 16)
    const t = ski ? lerp(.585, .046, clock / 22) : bike ? lerp(.046, .81, (clock - 22) / 26) : lerp(.81, .585, fall)
    const desired = heart > .48 ? 'chute' : ski ? 'ski' : bike ? 'bike' : 'chute'
    if (mode !== desired) {
      scale = Math.max(0, scale - dt * 7.5)
      if (scale === 0) mode = desired
    } else scale = Math.min(1, scale + dt * 6)
    for (const key of ['ski', 'bike', 'chute'] as const) gear[key].visible = poses[key].visible = mode === key
    const jump = mode === 'ski' ? Math.max(0, Math.sin(clock * .74)) ** 4 : 0
    trackPoint(t, root.position)
    trackPoint(t + .0001, along).sub(root.position).normalize()
    if (mode !== 'bike') along.negate()
    across.set(0, 1, 0).cross(along).normalize().negate()
    up.crossVectors(across, along)
    root.quaternion.setFromRotationMatrix(basis.makeBasis(along, up, across))
    const parachuting = mode === 'chute'
    wake.visible = !parachuting && air > .015
    goldLine.opacity = air * .83
    snow.material.opacity = air * (.28 + .48 * beat)
    if (parachuting) {
      root.position.x += Math.sin(Math.PI * fall) * 1.34
      root.position.y += Math.sin(Math.PI * fall) * .35
    }
    root.position.y += jump * .23
    // When the road dissolves, the rider sails across the opening in the photo formation.
    const slide = clock * tau * 3 / 64
    const altitude = -.96 + Math.cos(slide * 1.4) * .31 - (parachuting ? .38 : 0)
    aim.set(Math.sin(slide) * (1.56 - heart * 1.05), altitude, 1.55)
    aim.applyQuaternion(camera.quaternion)
    root.position.lerp(aim, air)
    orientation.setFromEuler(heading.set(0, parachuting ? -1.04 : -Math.PI / 2 + 1.17 * Math.tanh(3 * Math.cos(slide)), 0)).premultiply(camera.quaternion)
    root.quaternion.slerp(orientation, parachuting ? 1 : air)
    root.rotateX(Math.sin(clock * .48) * .086)
    root.rotateZ(parachuting ? Math.sin(clock * .45) * .12 : jump * .15)
    const shrink = parachuting ? .82 : 1
    root.scale.setScalar(visibility * scale * shrink * (.91 + .13 * air + beat * .033))
    root.visible = visibility > .02
    rider.position.set(mode === 'bike' ? -.117 : 0, mode === 'bike' ? .647 : .603, 0)
    body.rotation.z = mode === 'bike' ? -.32 : mode === 'ski' ? -.17 - jump * .12 : .07
    body.position.y = beat * .029
    gear.chute.rotation.z = Math.sin(clock * .43) * .062
    glow.material.opacity = .18 + beat * .19 + .46 * (1 - scale)
    return mode
  }
}
