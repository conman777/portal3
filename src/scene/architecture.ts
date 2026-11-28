import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Chamber } from '../levels/schema'
import { observationBay } from './observation'
import { metal, texture } from './materials'

// Each stencil occupies a 64-unit square on the printed hazard strip.
const stencils = {
  Cube: 'M8 20 32 8 56 20 32 33Z M8 20V45L32 57 56 45V20 M32 33V57',
  Button: 'M7 49H57L52 41H12Z M17 40V34H47V40 M32 6V27 M23 18L32 27 41 18',
  Fizzler: 'M7 8V55 M57 8V55 M15 10L24 20 16 30 25 40 16 53 M32 10L41 20 33 30 42 40 33 53 M48 12V52',
  Fling: 'M6 55H23 M42 27H58 M13 45V22 M7 28L13 20 19 28 M23 42Q37 3 51 16 M42 16H52V7',
  Beam: 'M5 22H16V43H5Z M18 32H46 M49 23L52 28 58 24 M49 40L54 36 59 41 M52 32H61',
  Relay: 'M8 32H56 M18 48H46 M22 44V17L32 12 42 17V44 M26 30L32 21 38 30 32 40Z',
  Prism: 'M15 43L32 14 50 43Z M3 36H24L42 28 58 12 M28 48L51 48',
  Bridge: 'M6 47L39 15H58L25 47Z M9 53H27L58 22 M20 35H38 M30 25H48',
  Funnel: 'M5 16V48 M10 12C22 12 21 52 33 52S44 12 57 12 M10 52C22 52 21 12 33 12S44 52 57 52 M16 32H56 M49 25L57 32 49 39',
  Void: 'M3 21H18V29H3 M47 21H61V29H47 M24 17L39 29 M31 24L26 32 36 38 M40 15A3 3 0 1 0 40 21A3 3 0 1 0 40 15 M4 52Q10 44 17 52T30 52T44 52T58 52',
  Catapult: 'M4 54H27L6 44Z M13 43Q28 3 51 13 M43 15L53 13 48 4 M31 32L39 25 46 33 38 40Z',
}
type Icon = keyof typeof stencils

function signFace(l: Chamber) {
  const icons: Icon[] = ['Cube']
  if (l.buttons.length) icons.push('Button')
  if (l.fizzlers.length) icons.push('Fizzler')
  if (l.id === 'chamber02' || l.id === 'chamber05' || l.id === 'chamber07') icons.push('Fling')
  if (l.lasers?.length) icons.push('Beam', 'Prism')
  if (l.relays?.length) icons.push('Relay')
  if (l.funnels?.length) icons.push('Funnel')
  if (l.bridges?.length) icons.push('Bridge')
  if (l.hazards?.some(h => !h.playerOnly)) icons.push('Void')
  if (l.faithPlates?.length) icons.push('Catapult')
  return texture((c, w, h) => {
    const paper = c.createLinearGradient(0, 0, w, h)
    paper.addColorStop(0, '#f1f4e9')
    paper.addColorStop(0.52, '#fffff3')
    paper.addColorStop(1, '#dce3d7')
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    const ink = '#18201f'
    c.fillStyle = ink
    c.save()
    c.translate(62, 60)
    for (let j = 0; j < 8; j++) {
      c.rotate(Math.PI / 4)
      c.fill(new Path2D('M-3 -27L16 -21 5 -6 -9 -10Z'))
    }
    c.restore()
    c.font = 'bold 31px "Barlow Condensed", sans-serif'
    c.fillText('APERTURE LABORATORIES', 103, 71)
    c.fillRect(36, 99, 440, 4)
    c.font = '700 355px "Barlow Condensed", sans-serif'
    c.fillText(l.number, 22, 378)
    c.font = '700 38px "Barlow Condensed", sans-serif'
    c.fillText(l.title.toUpperCase(), 36, 441, 440)
    c.font = '24px monospace'
    const difficulty = l.difficulty ?? 'standard'
    const advanced = difficulty !== 'standard'
    const stages = advanced ? 3 : 5
    const start = advanced ? 217 : 151
    const pitch = (481 - start) / stages
    c.fillText(advanced ? difficulty.replace('-', ' ').toUpperCase() : l.number + '/05', 36, 492)
    for (let i = 0; i < stages; i++) {
      c.fillStyle = i < Number(l.number) - (difficulty === 'grandmaster' ? 8 : advanced ? 5 : 0) ? ink : '#bfc7bd'
      c.fillRect(start + i * pitch, 475, pitch - 6, 17)
    }
    c.fillStyle = ink
    c.fillRect(36, 523, 440, 3)
    c.font = 'bold 22px "Barlow Condensed", sans-serif'
    c.fillText('TEST ELEMENTS', 36, 561)
    icons.forEach((icon, index) => {
      c.save()
      const cell = Math.min(89, 440/icons.length)
      c.translate(36 + index * cell, 582)
      c.scale(cell/89, cell/89)
      c.fillRect(0, 0, 80, 80)
      c.translate(8, 8)
      c.strokeStyle = '#f1f5e9'
      c.lineWidth = 3.8
      c.lineJoin = 'round'
      c.stroke(new Path2D(stencils[icon]))
      c.restore()
    })
    c.fillRect(36, 693, 440, 2)
    c.font = '18px monospace'
    c.fillText('ENRICHMENT CENTER', 36, 730)
    c.fillText('TC / ' + l.number, 395, 730)
  }, 512, 768)
}

function weathering(scene: T.Scene, level: Chamber) {
  function mark(map: T.Texture, width: number, height: number, opacity: number) {
    const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({
      map, opacity, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }))
    scene.add(mesh)
    return mesh
  }
  const rubber = texture((c, w) => {
    c.strokeStyle = '#2d2b28'
    for (let j = 0; j < 43; j++) {
      const a = j * 2.39996, radius = w*(.402+.054*Math.sin(j*14.81))
      c.globalAlpha = .13+.16*(1+Math.cos(j))
      c.lineWidth = 1+j%3
      c.beginPath()
      c.arc(w/2, w/2, radius, a, a+.22+(j%6)*.13)
      c.stroke()
    }
  })
  function horizontal(mesh: T.Mesh, x: number, y: number, z: number) {
    mesh.position.set(x, y+.008, z)
    mesh.rotation.x = -Math.PI/2
  }
  for (const button of level.buttons)
    horizontal(mark(rubber, button.radius*2.8, button.radius*2.8, .55), ...button.center)
  for (const plate of level.faithPlates ?? [])
    horizontal(mark(rubber, plate.size[0]*1.6, plate.size[2]*1.65, .55), ...plate.center)

  const window = level.walls.find(w => w.id === (level.observationWall ?? 'north-east'))!
  const streak = texture((c,w,h) => {
    for (let i=0; i<84; i++) {
      const x = (i*.618034%1)*w, len = h*(.09+.88*(.5+.5*Math.sin(i*1.75))**2)
      const gradient = c.createLinearGradient(0,0,0,len)
      gradient.addColorStop(0,'rgba(35,30,22,.48)')
      gradient.addColorStop(1,'rgba(35,30,22,0)')
      c.fillStyle = gradient
      c.fillRect(x,0,1+(i%4),len)
    }
  })
  const {x,y,width} = observationBay(level)
  const z = window.center[2], sill = y - 1.45
  const damp = mark(streak, width, 1.18, .35)
  damp.name = window.id
  damp.position.set(x, sill-.59, z+window.size[2]/2+.003)

  // A flush slotted drain and its runoff share one small floor decal.
  const drain = texture((c,w,h) => {
    c.drawImage(streak.image, w*.33,h*.40,w*.34,h*.54)
    c.fillStyle = '#51595a'
    c.fillRect(w*.32,h*.32,w*.36,h*.14)
    c.fillStyle = '#242a2b'
    for (let j=0; j<10; j++) c.fillRect(w*(.33+j*.035),h*.337,w*.017,h*.105)
  })
  const drainZ = .62
  const deck = Math.max(...level.walls.filter(w => w.id.includes('floor') &&
    Math.abs(x-w.center[0]) <= w.size[0]/2 && Math.abs(drainZ-w.center[2]) <= w.size[2]/2)
    .map(w => w.center[1]+w.size[1]/2))
  if (Number.isFinite(deck)) horizontal(mark(drain, 1.5, 1.5, .86), x, deck, drainZ)

  if (level.id === 'chamber08') {
    const fiducial = texture((c,w,h) => {
      c.strokeStyle = '#e9cc78'
      c.lineWidth = 9
      for (let i = 0; i < 4; i++) {
        c.translate(w/2,h/2)
        c.rotate(Math.PI/2)
        c.translate(-w/2,-h/2)
        c.beginPath()
        c.moveTo(w*.17,h*.36)
        c.lineTo(w*.17,h*.17)
        c.lineTo(w*.36,h*.17)
        c.stroke()
      }
    })
    const registration = mark(fiducial,1.52,1.52,.83)
    horizontal(registration,6,0,3)
    registration.rotateZ(Math.PI/4)
  }

  if (level.id === 'chamber03') {
    const laser = level.lasers![0]
    const scorch = texture((c,w,h) => {
      for (let j=0; j<32; j++) {
        const a=j*2.4, r=Math.sqrt(j/32)*w*.24
        const px=w/2+Math.cos(a)*r, py=h/2+Math.sin(a)*r
        const g=c.createRadialGradient(px,py,0,px,py,w*(.19-.002*j))
        g.addColorStop(0,'rgba(49,34,25,.68)')
        g.addColorStop(1,'rgba(53,44,37,0)')
        c.fillStyle=g
        c.fillRect(0,0,w,h)
      }
    })
    const burn = mark(scorch,.66,.66,.83)
    burn.rotation.y = -Math.PI/2
    burn.position.set(level.room.max[0]-.018, laser.origin[1], laser.origin[2])
  }
}

export function fittings(scene: T.Scene, l: Chamber, camera: T.Group) {
  weathering(scene, l)
  const door = l.doors.find((d) => d.kind === 'chamberlock')!
  const frame = new T.Group()
  frame.name = 'TestSign'
  frame.position.fromArray(door.center)
  if (door.rotation) frame.quaternion.fromArray(door.rotation)
  const side = ['chamber02', 'chamber04', 'chamber10'].includes(l.id) ? 1 : -1
  frame.translateX(side * (door.width / 2 + 1.12))
  // Blind Carbon has a live optical receiver on the same jamb.
  frame.translateY(l.id === 'chamber27' ? 3.05 : 2.12)
  scene.add(frame)
  const bezel = new T.Mesh(new RoundedBoxGeometry(1.16, 1.71, 0.098, 2, 0.034), metal(0x515d5c, .32, .72))
  bezel.position.z = 0.048
  frame.add(bezel)
  const map = signFace(l)
  // A solid acrylic insert closes the 16 mm reveal between print and metal.
  const diffuser = new T.MeshStandardMaterial({ color: 0xc6d1cc, roughness: .38, emissive: 0x373e39 })
  const artwork = new T.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .70, roughness: .43,
  })
  const insert = new T.BoxGeometry(1.08, 1.62, .024).translate(0, 0, -.012)
  const face = new T.Mesh(insert, [diffuser, diffuser, diffuser, diffuser, artwork, diffuser])
  face.position.z = 0.113
  frame.add(face)

  // Bolt the camera above the observation glazing on its host wall.
  const pier = l.walls.find(w => w.id === (l.observationWall ?? 'north-east'))!
  camera.name = pier.id
  const bay = observationBay(l)
  camera.position.set(bay.x - bay.width * .53, bay.y + 1.80,
    pier.center[2] + pier.size[2] / 2)
  scene.add(camera)
  const head = camera.getObjectByName('CameraHead')!
  head.rotation.order = 'YXZ'
  // Pulsing red recording tally LED mounted on the CCTV housing bezel.
  const tallyMat = new T.MeshBasicMaterial({ color: new T.Color(2.6, 0.14, 0.08) })
  const tally = new T.Mesh(new T.SphereGeometry(0.018, 8, 6), tallyMat)
  tally.position.set(0.075, 0.055, 0.21)
  head.add(tally)

  // Living telemetry screens inside the warm observation room so the facility feels occupied.
  const monitorMat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float time; varying vec2 vUv;
      void main(){
        float scan = .82 + .18 * sin(vUv.y * 42. - time * 3.5);
        float barRow = step(.22, fract(vUv.y * 5. + floor(time * .35) * .2));
        float graph = exp(-28. * abs(vUv.y - (.52 + .18 * sin(vUv.x * 9. - time * 2.2) * cos(vUv.x * 4. + time * .7))));
        float cols = step(.08, fract(vUv.x * 4.)) * step(.2, vUv.x) * step(vUv.x, .88);
        vec3 cyan = vec3(.22, .78, .96) * (.22 + .35 * barRow * cols) + vec3(.98, .64, .18) * graph * .9;
        vec2 edge = min(vUv, 1. - vUv);
        float border = smoothstep(0., .08, min(edge.x, edge.y));
        gl_FragColor = vec4(cyan * scan, border * .52);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const monitorZ = pier.center[2] - pier.size[2] / 2 - 1.06
  for (const offset of [-0.36, 0.36]) {
    const screen = new T.Mesh(new T.PlaneGeometry(0.46, 0.28), monitorMat)
    screen.name = pier.id
    screen.position.set(bay.x + offset, bay.y - 0.14, monitorZ)
    scene.add(screen)
  }

  const local = new T.Vector3()
  let last = performance.now()
  return (eye: T.Vector3) => {
    const now = performance.now()
    const dt = Math.min((now - last) / 1000, 0.12)
    last = now
    const sec = now / 1000
    monitorMat.uniforms.time.value = sec
    camera.worldToLocal(local.copy(eye)).sub(head.position)
    const yaw = T.MathUtils.clamp(Math.atan2(local.x, local.z), -1.30, 1.30)
    const pitch = T.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.35, 1.04)
    head.rotation.y = T.MathUtils.damp(head.rotation.y, yaw, 5, dt)
    head.rotation.x = T.MathUtils.damp(head.rotation.x, pitch, 5, dt)
    const tracked = Math.abs(head.rotation.y - yaw) < 0.14
    const pulse = tracked ? 1.0 : 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(sec * 4.2))
    tallyMat.color.setRGB(2.8 * pulse, 0.14 * pulse, 0.08 * pulse)
  }
}
