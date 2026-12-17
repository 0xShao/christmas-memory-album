import * as T from 'three'
import { createRideDirector, type RidePose } from './rideDirector'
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
  let m = new Toy()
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
  }
  const coat = m.mesh(material)
  m = new Toy()
  for (const side of [-1, 1]) m.ball(ivory, [.027, .65, side * .185], [.14, .161, .098])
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
  const head = m.mesh(material)
  head.geometry.translate(0, -.56, 0)
  head.position.y = .56
  coat.add(head)
  return { coat, head }
}

// A single skeleton survives all three rides. Move the joints and glove targets,
// then batch the rounded joints and the segments into two draw calls.
function articulatedLimbs(rider: T.Group) {
  const material = new T.MeshStandardMaterial({ roughness: .52 })
  const balls = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), material, 22)
  const rods = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 9), material, 14)
  for (const mesh of [balls, rods]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    rider.add(mesh)
  }
  const up = new T.Vector3(0, 1, 0)
  const joint = new T.Object3D()
  const axis = new T.Vector3(), color = new T.Color()
  const hip = new T.Vector3(), knee = new T.Vector3(), boot = new T.Vector3()
  const shoulder = new T.Vector3(), elbow = new T.Vector3(), hand = new T.Vector3()
  const wrist = new T.Vector3(), pole = new T.Vector3(), handle = new T.Vector3()
  const mouth = new T.Vector3(), target = new T.Vector3()
  let painted = false
  function draw(mesh: T.InstancedMesh, tint: string) {
    joint.updateMatrix()
    if (!painted) mesh.setColorAt(mesh.count, color.set(tint))
    mesh.setMatrixAt(mesh.count++, joint.matrix)
  }
  function ball(p: T.Vector3, tint: string, x: number, y: number, z: number) {
    joint.position.copy(p)
    joint.quaternion.identity()
    joint.scale.set(x, y, z)
    draw(balls, tint)
  }
  function rod(a: T.Vector3, b: T.Vector3, tint: string, radius: number) {
    axis.subVectors(b, a)
    joint.position.lerpVectors(a, b, .5)
    joint.scale.set(radius, axis.length(), radius)
    joint.quaternion.setFromUnitVectors(up, axis.normalize())
    draw(rods, tint)
  }
  return (pose: RidePose, crouch: number, lean: number) => {
    const { bike, chute, ski, kiss, reach } = pose
    balls.count = rods.count = 0
    for (const s of [-1, 1]) {
      const z = s * .171
      hip.set(0, .06, z * .7)
      boot.set(-.065 + .191 * bike + .298 * chute, -.358 + .107 * bike + crouch, z)
      knee.set(.112 + .139 * bike + crouch * .72, -.114 + crouch * .72, z)
      rod(hip, knee, red, .114)
      ball(knee, red, .114, .114, .114)
      rod(knee, boot, wine, .09)
      ball(target.copy(boot).addScaledVector(up, .072), ivory, .11, .065, .113)
      ball(boot, leather, .144, .101, .108)
      target.copy(boot)
      target.x += .08
      target.y -= .028
      ball(target, leather, .14, .075, .108)

      const wave = s > 0 ? kiss : 0
      shoulder.set(-Math.sin(lean) * .46, Math.cos(lean) * .46, z)
      elbow.set(-.085 + .305 * bike, .349 + .185 * chute, s * .313)
      hand.set(.261 + .309 * bike - .182 * chute, .285 + .101 * bike + .56 * chute, s * (.324 + .098 * chute))
      if (wave > 0) {
        // Glove to the mouth, hold for a beat, then open the arm toward the viewer.
        mouth.set(.484, .608, .046).applyAxisAngle(axis.set(0, 0, 1), lean)
        hand.lerp(mouth.lerp(target.set(.63, .72, .352), reach), wave)
        elbow.lerp(target.set(.217 + .085 * reach, .367 + .159 * reach, .34), wave)
      }
      wrist.copy(hand).lerp(elbow, .24)
      rod(shoulder, elbow, red, .106)
      ball(elbow, red, .103, .105, .102)
      rod(elbow, wrist, red, .092)
      ball(wrist, ivory, .097, .091, .096)
      ball(hand, leather, .105, .09, .092)
      const length = ski * (1 - wave)
      pole.copy(hand).lerp(target.set(-.507, -.461 + crouch, s * .38), length)
      rod(hand, pole, gold, .014 * length)
      ball(pole.lerp(hand, .07), red, .052 * length, .022 * length, .052 * length)
      handle.set(.55, .318, 0)
      rod(handle, target.set(.57, .386, s * .324), chrome, .019 * bike)
    }
    painted = true
    rods.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true
  }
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
  const rim = new Toy()
  rim.add(new T.TorusGeometry(.205, .069, 8, 24), leather)
  rim.add(new T.TorusGeometry(.155, .026, 6, 24), gold)
  for (let j = 0; j < 4; j++) rim.box(chrome, [0, 0, 0], [.294, .016, .033], j * Math.PI / 4)
  const rear = rim.mesh(material)
  const front = rear.clone()
  rear.position.set(-.566, .276, 0)
  front.position.set(.565, .276, 0)
  for (const x of [-.566, .565]) {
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
  const frame = m.mesh(material)
  frame.add(rear, front)
  return { frame, rear, front }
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

function flyingKiss(scene: T.Scene, halo: T.Texture) {
  const shape = new T.Shape()
  shape.moveTo(0, -.45)
  shape.bezierCurveTo(-.12, -.32, -.54, -.09, -.48, .21)
  shape.bezierCurveTo(-.43, .48, -.13, .46, 0, .28)
  shape.bezierCurveTo(.13, .46, .43, .48, .48, .21)
  shape.bezierCurveTo(.54, -.09, .12, -.32, 0, -.45)
  const model = new T.ExtrudeGeometry(shape, {
    depth: .09, bevelThickness: .065, bevelSize: .045, bevelSegments: 3, curveSegments: 10,
  })
  const heart = new T.Group()
  const candy = new T.Mesh(model, new T.MeshStandardMaterial({
    color: '#ff1f51', roughness: .23, emissive: '#be0a31', emissiveIntensity: .52,
  }))
  const glint = new T.Mesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: '#fff2db' }))
  glint.position.set(-.29, .3, .17)
  glint.scale.set(.087, .042, .026)
  glint.rotation.z = .58
  const light = new T.Sprite(new T.SpriteMaterial({
    map: halo, color: '#ff5878', opacity: .64, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  light.scale.setScalar(2.8)
  heart.add(candy, glint, light)
  scene.add(heart)
  const origin = new T.Vector3()
  let active = false
  return (rider: T.Group, progress: number, camera: T.Camera, visible: number) => {
    heart.visible = progress > 0 && progress < 1 && visible > .01
    if (!heart.visible) { active = false; return }
    if (!active) {
      rider.localToWorld(origin.set(.58, .68, .18))
      origin.sub(camera.position).applyQuaternion(heart.quaternion.copy(camera.quaternion).invert())
      active = true
    }
    const p = progress
    heart.position.set(origin.x + 1.04 * p + .18 * Math.sin(p * Math.PI),
      origin.y + 1.04 * p + .33 * Math.sin(Math.PI * p), origin.z + 2.3 * p)
    heart.position.applyQuaternion(camera.quaternion).add(camera.position)
    heart.quaternion.copy(camera.quaternion)
    heart.rotateZ(.31 * Math.sin(p * tau))
    heart.rotateY(.42 * Math.sin(p * Math.PI))
    heart.scale.setScalar(.72 * visible * Math.sin(Math.PI * p) ** .6)
  }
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
  const director = createRideDirector()
  const sendHeart = flyingKiss(scene, halo)
  const { coat, head } = jacket(material)
  const board = skis(material)
  const bike = motorcycle(material)
  const canopy = parachute(material)
  const animateLimbs = articulatedLimbs(rider)
  const stunt = new T.Group()
  rider.add(coat, canopy)
  stunt.add(rider, bike.frame, board)
  root.add(stunt)
  const glow = new T.Sprite(new T.SpriteMaterial({ map: halo, color: '#ffb34e', blending: T.AdditiveBlending, transparent: true, depthWrite: false }))
  glow.position.set(0, .56, 0)
  glow.scale.setScalar(2.35)
  root.add(glow)
  scene.add(root)
  const along = new T.Vector3(), up = new T.Vector3(), across = new T.Vector3()
  const aim = new T.Vector3(), orientation = new T.Quaternion(), basis = new T.Matrix4()
  const heading = new T.Euler(), trackRotation = new T.Quaternion()
  const pivot = new T.Vector3(), vertical = new T.Vector3(0, 1, 0)
  let clock = 0, last = -1, roll = 0
  const state = { mode: 'ski' as RidePose['mode'], action: 'glide' }
  return (time: number, visibility: number, beat: number, flight: Flight, camera: T.Camera) => {
    const dt = last < 0 ? 0 : Math.max(0, Math.min(.065, time - last))
    const first = last < 0 || time === 0
    last = time
    const pose = director(flight, dt, visibility > .8)
    const { ski, bike: riding, chute, change, wheelie, jump, tuck, flip, kiss } = pose
    const { summit, descent, settled: rest } = flight
    const speed = lerp(.74, flight.tempo * (.72 + flight.energy * .35 + beat * .13), flight.motion)
    if (visibility > .98) clock += dt * speed * (1 - rest)
    const air = flight.amount * (1 - summit)
    const heart = flight.heart * air
    // Ease only the take-off and braking so the shorter note doesn't rush the middle turns.
    const edge = .14
    const slope = (descent < edge ? descent ** 2 / (2 * edge)
      : descent > 1 - edge ? 1 - edge - (1 - descent) ** 2 / (2 * edge)
      : descent - edge / 2) / (1 - edge)
    const height = lerp(pose.height + Math.sin(clock * .32) * .014, 1 - slope, summit)
    const impact = Math.sin(rest * Math.PI)
    const crouch = .145 * tuck + .108 * impact
    trackPoint(height, root.position)
    trackPoint(Math.max(0, height - .0001), along)
    if (height < .0001) along.copy(root.position).sub(trackPoint(height + .0001, aim))
    else along.sub(root.position)
    along.normalize()
    across.crossVectors(along, vertical).normalize()
    up.crossVectors(across, along)
    trackRotation.setFromRotationMatrix(basis.makeBasis(along, up, across))
    trackRotation.multiply(orientation.setFromAxisAngle(vertical, -Math.PI * riding))
    // The skier rests at the star, then meets the first turn of the gold track.
    const perched = summit * (1 - T.MathUtils.smoothstep(descent, 0, .17))
    aim.set(0, 0, .76).applyQuaternion(camera.quaternion)
    aim.y += 4.74
    root.position.lerp(aim, perched)
    root.position.y += chute * (.19 + .21 * Math.cos(clock * .52)) + .29 * change
    root.position.x += chute * .74 * Math.sin(clock * .26)
    const slide = clock * .255
    const altitude = -.97 + Math.cos(slide * 1.4) * .26 - chute * .36
    aim.set(Math.sin(slide) * (1.55 - heart * 1.06), altitude, 1.62 + wheelie * 1.4)
    aim.applyQuaternion(camera.quaternion)
    root.position.lerp(aim, air)
    // Keep a profile through the somersault and turn three-quarters for the kiss.
    const focus = Math.max(chute, kiss, rest, perched)
    let yaw = -Math.PI / 2 + 1.17 * Math.tanh(3 * Math.cos(slide))
    yaw = lerp(yaw, -1.09, focus)
    orientation.setFromEuler(heading.set(0, yaw, 0)).premultiply(camera.quaternion)
    trackRotation.slerp(orientation, Math.max(air, focus))
    if (first) root.quaternion.copy(trackRotation)
    else root.quaternion.rotateTowards(trackRotation, dt * (summit > .01 ? 8.2 : 4.9))
    root.scale.setScalar(visibility * (1 - .18 * chute - .24 * perched) * (.93 + .13 * air + beat * .022))
    root.visible = visibility > .02
    wake.visible = air > .015 && chute < .995
    goldLine.opacity = air * .83 * (1 - chute)
    snow.material.opacity = air * (.28 + .48 * beat) * (1 - chute)

    // Move the centre of mass along a parabola. The rail stays beneath the skier.
    // A wheelie instead pivots about the rear axle so the tyre stays on the road.
    const rotation = flip * tau + wheelie * .79
    pivot.set(-.566 * riding, lerp(.77, .276, riding), 0)
    stunt.rotation.set(.085 * Math.sin(clock * .44) * (1 - rest), 0, rotation)
    stunt.position.copy(pivot).applyQuaternion(stunt.quaternion).negate().add(pivot)
    stunt.position.y += 1.09 * jump
    const lean = lerp(-.16 * ski - .31 * riding + .07 * chute - .32 * tuck - .15 * impact, 0, kiss)
    rider.position.set(-.117 * riding, .603 + .044 * riding - crouch, 0)
    coat.rotation.z = lean + wheelie * .12
    head.rotation.set(.065 * Math.sin(clock * .74) * (1 - rest), -.21 * kiss, .09 * kiss - .11 * impact)
    animateLimbs(pose, crouch, lean)

    // Keep the rider full-sized. Retract the runners, unfold the wheels under
    // the saddle and open the canopy from its harness, with overlapping motion.
    board.visible = ski > .001
    board.scale.set(ski, Math.sqrt(ski), .35 + .65 * ski)
    board.position.y = (1 - ski) * .22
    bike.frame.visible = riding > .001
    bike.frame.scale.set(riding ** .68, riding, Math.sqrt(riding))
    bike.frame.position.y = (1 - riding) * .48
    roll = (roll - dt * speed * 4.5 * riding) % tau
    bike.rear.rotation.z = roll
    bike.front.rotation.z = roll
    canopy.visible = chute > .001
    const width = chute ** 1.35 * (1 + change * .23)
    canopy.scale.set(width, Math.sqrt(chute), width)
    canopy.position.y = (1 - canopy.scale.y) * .73
    canopy.rotation.z = Math.sin(clock * .43) * .078
    glow.material.opacity = .17 + beat * .14 + .42 * change + impact * .5
    sendHeart(rider, pose.heart, camera, visibility)
    state.mode = pose.mode
    state.action = rest >= 1 ? 'home' : descent > 0 ? 'descent' : summit > .01 ? 'summit'
      : change > .01 ? 'change' : pose.trick || 'glide'
    return state
  }
}
