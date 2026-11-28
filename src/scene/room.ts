import { circuitPowered } from '../physics/circuits'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Assets } from './assets'
import { transportFixtures } from './transport'
import { laserFixtures } from './lasers'
import { fittings } from './architecture'
import { panelFrame, transfer, distance, RX, RY } from '../portal/math'
import type { Chamber } from '../levels/schema'
import { box, emit, metal, finishPuzzleProp, print, texture } from './materials'
import { leafPosition, type ChamberPhysics } from '../physics/chamber'

export const cutawayWalls = new Set(['ceiling', 'laser-hanger', 'left', 'south', 'alcove-roof', 'gallery-screen', 'gallery-sill',
  'bulkhead-south', 'bulkhead-header', 'sight-screen', 'prism-vault-header'])

export function buildRoom(scene: T.Scene, l: Chamber, assets: Assets) {
  scene.background = new T.Color(0x727e7d)
  const steel = metal(0x454c4d, 0.42, 0.63),
    trim = metal(0x242b2d),
    amber = emit(0xffb339),
    lamp = emit(0xfff5d8)
  lamp.color.multiplyScalar(3)
  const [w, h, d] = l.room.max.map((v, i) => v - l.room.min[i])
  const track = fittings(scene, l, assets.camera)
  if (l.id === 'chamber01') {
    const wall = assets.shell.getObjectByName('right')
    wall?.updateWorldMatrix(true, true)
    // Keep the recessed linkage behind the enamel on the baked vault wall.
    wall?.traverse(node => {
      if (!(node instanceof T.Mesh) || node.material.name !== 'Basalt 2') return
      const positions = node.geometry.getAttribute('position')
      const point = new T.Vector3()
      for (let i = 0; i < positions.count; i++) {
        node.localToWorld(point.fromBufferAttribute(positions, i))
        if (point.y < 3.25 || point.y > 3.58 || point.x >= w + .26) continue
        point.x += .15
        node.worldToLocal(point)
        positions.setXYZ(i, point.x, point.y, point.z)
      }
      positions.needsUpdate = true
    })
    // Support the full vent housing across the opening in the near jamb.
    box(scene, [1.32, .52, 1.02], [w + .66, 1.15, .75], trim).name = 'right'
  }
  if (l.id === 'chamber11') {
    const oldBaffle = assets.shell.getObjectByName('catch-baffle')
    if (oldBaffle) oldBaffle.visible = false
  }
  const staticRoots = new Set<T.Object3D>(assets.shell.children)
  scene.add(...assets.shell.children.slice())
  const profiles = new Map<string, typeof assets.hardware>()
  for (const item of assets.hardware ?? []) {
    const [x,,z] = item.position
    const key = [item.group, item.shape, Math.floor(x/8), Math.floor(z/8)].join('/')
    const parts = profiles.get(key) ?? []
    parts.push(item)
    profiles.set(key,parts)
  }
  for (const parts of profiles.values()) {
    const first = parts[0]
    const profile = first.shape === 'bolt' ? new T.CylinderGeometry(.5,.5,1,8).rotateZ(Math.PI/2) : new T.BoxGeometry()
    const instances = new T.InstancedMesh(profile, steel, parts.length)
    const mount = new T.Object3D()
    parts.forEach((part,i) => {
      mount.position.fromArray(part.position)
      mount.scale.fromArray(part.size)
      mount.rotation.x = part.tilt
      mount.updateMatrix()
      instances.setMatrixAt(i,mount.matrix)
    })
    instances.name = first.group
    instances.castShadow = instances.receiveShadow = true
    scene.add(instances)
  }
  // Continue the exterior masonry down to the tank bed wherever the waterline
  // is below the wall. Keep the removable sides attached to the menu cutaway.
  const sideWall = l.walls.find(wall => wall.id === 'left')
  const wallBase = sideWall && sideWall.center[1] - sideWall.size[1] / 2
  for (const zone of l.hazards ?? []) {
    if (zone.playerOnly || wallBase === undefined || zone.max[1] >= wallBase) continue
    const height = wallBase - zone.min[1], y = wallBase - height / 2
    const [x, , z] = zone.min, [X, , Z] = zone.max
    if (x === l.room.min[0]) box(scene, [.16, height, Z-z], [x-.08, y, (z+Z)/2], trim).name = 'left'
    if (X === l.room.max[0]) box(scene, [.16, height, Z-z], [X+.08, y, (z+Z)/2], trim)
    if (z === l.room.min[2]) box(scene, [X-x, height, .16], [(x+X)/2, y, z-.08], trim)
    if (Z === l.room.max[2]) box(scene, [X-x, height, .16], [(x+X)/2, y, Z+.08], trim).name = 'south'
  }
  for (const p of l.panels) {
    if (Math.abs(p.normal[1]) > 0.9) continue
    const group = new T.Group()
    group.name = p.wall
    scene.add(group)
    panelFrame(p).decompose(group.position, group.quaternion, group.scale)
    const centered = l.id === 'chamber02' && p.wall === 'launch'
    const stencil = print(group, l.number, [centered ? 0 : p.halfWidth * 0.6, centered ? 0 : p.halfHeight - 0.75, 0.0155], 1.6, 1, 0, '#848e86')
    stencil.material.transparent = false
    stencil.material.alphaTest = 0.45
    stencil.material.polygonOffset = false
    stencil.material.depthWrite = true
    stencil.renderOrder = -1
  }
  for (const g of l.glass) {
    const frame = new T.Group()
    scene.add(frame)
    staticRoots.add(frame)
    frame.position.fromArray(g.center)
    if (g.rotation) frame.quaternion.fromArray(g.rotation)
    const [x, y, z] = [0, 0, 0],
      [thick, height, depth] = g.size
    const glassMat = new T.MeshPhysicalMaterial({
      color: 0x8dc7ce,
      transparent: true,
      opacity: 0.15,
      roughness: 0.07,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      ior: 1.52,
      metalness: 0.1,
      depthWrite: false,
    })
    glassMat.onBeforeCompile = (shader) => {
      shader.uniforms.paneHalfSize = { value: new T.Vector2(depth / 2, height / 2) }
      shader.vertexShader = 'varying vec2 paneCoord;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n paneCoord = position.zy;',
      )
      shader.fragmentShader = 'uniform vec2 paneHalfSize; varying vec2 paneCoord;\n' + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float grazing = pow(max(0., 1. - abs(dot(normal / max(length(normal), 1e-4), vViewPosition / max(length(vViewPosition), 1e-4)))), 3.0);
        vec2 edgeDistance = paneHalfSize - abs(paneCoord);
        float edge = 1.-smoothstep(.006,.027,min(edgeDistance.x,edgeDistance.y));
        vec3 viewDir = vViewPosition/max(length(vViewPosition),1e-4);
        float diagonal = paneCoord.x*.48 + paneCoord.y + viewDir.x*.7;
        float band = 1.-smoothstep(.12,.67,abs(diagonal-.3));
        diffuseColor.a += .30*grazing + .21*edge + .041*band;
        outgoingLight += vec3(.35,.64,.70)*edge + vec3(.34,.48,.54)*band;
        outgoingLight += vec3(0.15, 0.24, 0.27) * grazing;
        #include <opaque_fragment>
      `,
      )
    }
    const pane = box(
      frame,
      [thick, Math.max(0.02, height - 0.004), Math.max(0.02, depth - 0.004)],
      [0, 0, 0],
      glassMat,
    )
    pane.castShadow = false
    for (const railY of [y - height / 2 + 0.036, y + height / 2 - 0.036])
      box(frame, [thick + 0.04, 0.07, depth], [x, railY, z], steel)
    const dots = texture((c, width, height) => {
      c.clearRect(0, 0, width, height)
      c.fillStyle = 'rgba(227,245,246,.62)'
      for (let i = 0; i < width; i += 9) {
        for (let j = 0; j < height; j += 9) c.fillRect(i, j, 3, 3)
      }
    })
    dots.wrapS = T.RepeatWrapping
    dots.repeat.x = depth * 2
    if (height >= 0.6) {
      const strip = new T.Mesh(
        new T.PlaneGeometry(depth, 0.055),
        new T.MeshBasicMaterial({ map: dots, transparent: true, side: T.DoubleSide, depthWrite: false }),
      )
      strip.rotation.y = -Math.PI / 2
      strip.position.set(x - thick / 2 - 0.002, y + 0.09, z)
      frame.add(strip)
    }
    if (l.id === 'chamber01') {
      print(
        frame,
        `VAULT   /   ${l.number}`,
        [x - thick / 2 - 0.003, y + 0.26, z - depth * 0.31],
        0.84,
        0.14,
        -Math.PI / 2,
        '#dce7df',
      )
    }
    const bays = Math.max(2, Math.round(depth / 2.2))
    for (let iz = 0; iz <= bays; iz++) {
      const cz = z - depth / 2 + (iz * depth) / bays
      box(frame, [thick + 0.008, Math.max(0.02, height - 0.006), 0.017], [x, y, cz], metal(0x718987))
      if (height >= 0.6) {
        for (const cy of [-height / 2 + 0.19, height / 2 - 0.17])
          box(frame, [thick + 0.05, 0.17, 0.068], [x, cy, cz], steel)
      }
    }
  }
  scene.add(new T.HemisphereLight(0xf5f7ee, 0x586679, 0.20))
  const key = new T.DirectionalLight(0xfff4de, 0.62)
  key.position.set(w * 0.35, h - 0.2, d * 0.65).add(new T.Vector3(...l.room.min))
  key.target.position.set(w * 0.8, 0, d * 0.4).add(new T.Vector3(...l.room.min))
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  const shadowSpan = Math.max(12, Math.max(w, d) * 0.72)
  const shadowFar = Math.max(25, Math.hypot(w, h, d) + 10)
  Object.assign(key.shadow.camera, {
    left: -shadowSpan,
    right: shadowSpan,
    bottom: -shadowSpan,
    top: shadowSpan,
    near: 0.1,
    far: shadowFar,
  })
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.03
  scene.add(key, key.target)
  const doorViews = l.doors.map((door) => {
    const frame = new T.Group()
    frame.name = door.wall ?? ''
    staticRoots.add(frame)
    frame.position.fromArray(door.center)
    if (door.rotation) frame.quaternion.fromArray(door.rotation)
    scene.add(frame)
    if (door.kind === 'chamberlock') {
      const wHalf = door.width * 0.5 + 0.01,
        hTop = door.height + 0.01
      const diagX = door.width * 0.28,
        diagY = door.height * 0.26
      const wallMatch = new T.MeshStandardMaterial({ color: 0xa4afb1, roughness: 0.78, metalness: 0.04 })
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const yEdge = sy > 0 ? hTop : 0
          const yDiag = sy > 0 ? hTop - diagY : diagY
          const tri = new T.Shape()
          tri.moveTo(sx * wHalf, yEdge)
          if (sx * sy > 0) {
            tri.lineTo(sx * diagX, yEdge)
            tri.lineTo(sx * wHalf, yDiag)
          } else {
            tri.lineTo(sx * wHalf, yDiag)
            tri.lineTo(sx * diagX, yEdge)
          }
          tri.closePath()
          const spandrel = new T.Mesh(new T.ShapeGeometry(tri), wallMatch)
          spandrel.position.set(0, 0, 0.01)
          spandrel.castShadow = false
          spandrel.receiveShadow = true
          frame.add(spandrel)
        }
      }
    }
    if (door.kind === 'chamberlock' && l.id !== 'chamber01') {
      const rx = door.width * 0.63,
        ry = door.height * 0.515,
        cy = door.height * 0.515
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) * Math.PI) / 4,
          b = a + Math.PI / 4
        const point = (t: number) => new T.Vector3(Math.cos(t) * rx, cy + Math.sin(t) * ry, 0.1)
        const start = point(a),
          end = point(b),
          delta = end.clone().sub(start)
        const segLen = delta.length() + 0.06
        const mid = start.clone().lerp(end, 0.5)
        const angle = Math.atan2(delta.y, delta.x)
        const segment = box(frame, [segLen, 0.15, 0.18], mid.toArray(), steel)
        segment.rotation.z = angle
        const accent = box(frame, [delta.length() * 0.68, 0.025, 0.025], [mid.x, mid.y, 0.195], lamp)
        accent.rotation.z = angle
      }
    }
    const lockLight = emit(0x75b9c4)
    if (door.kind === 'chamberlock') {
      const first = l.id === 'chamber01'
      const rx = door.width * (first ? 0.67 : 0.63)
      const ry = door.height * (first ? 0.57 : 0.515)
      const cy = door.height * (first ? 0.5 : 0.515)
      const z = first ? 0.26 : 0.19
      const bolts: T.BufferGeometry[] = [], rails: T.BufferGeometry[] = []
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4, b = a + Math.PI / 4
        const dx = rx * (Math.cos(b) - Math.cos(a)), dy = ry * (Math.sin(b) - Math.sin(a))
        const length = Math.hypot(dx, dy)
        const x = rx * Math.cos(a) + dx / 2 + 0.057 * dy / length
        const y = cy + ry * Math.sin(a) + dy / 2 - 0.057 * dx / length
        if (y < 0.035) continue
        rails.push(new RoundedBoxGeometry(length * 0.96, 0.075, 0.031, 1, 0.009)
          .rotateZ(Math.atan2(dy, dx)).translate(x, y, z))
        for (const end of [-0.39, 0.39])
          bolts.push(new T.CylinderGeometry(0.026, 0.029, 0.017, 6)
            .rotateX(Math.PI / 2).translate(x + dx * end, y + dy * end, z + 0.022))
      }
      for (const [parts, mat] of [[rails, steel], [bolts, trim]] as const) {
        frame.add(new T.Mesh(mergeGeometries(parts), mat))
        parts.forEach(part => part.dispose())
      }
    }
    if (door.kind === 'chamberlock')
      print(frame, 'EXIT   ↗', [0, door.height + 0.56, 0.05], 1.55, 0.32, 0, '#eee8d6')
    const leaves = [-1, 1].map((sign) => {
      const group = new T.Group()
      scene.add(group)
      group.name = frame.name
      group.quaternion.copy(frame.quaternion)
      if (door.kind === 'shutter') {
        const cassette = l.id === 'chamber06' || l.id === 'chamber09'
        const leaf = box(group, [door.width / 2, door.height, 0.12], [0, 0, 0],
          cassette ? trim : metal(0x6c7573, 0.45, 0.5))
        if (door.id === 'pit-shutter') {
          // Both broad faces share the same machining pitch in local metres.
          const uv = leaf.geometry.attributes.uv, pos = leaf.geometry.attributes.position
          const normal = leaf.geometry.attributes.normal
          for (let i = 0; i < uv.count; i++) {
            if (Math.abs(normal.getZ(i)) > .99) uv.setXY(i, pos.getX(i), pos.getY(i))
          }
        }
        if (cassette) {
          const width = door.width/2
          // Both sides face playable space. A raised perimeter and a split,
          // chamfered insert leave a recessed gasket between stamped plates.
          const rails: T.BufferGeometry[] = [], inserts: T.BufferGeometry[] = []
          for (const face of [-1,1]) {
            for (const edge of [-1,1]) {
              rails.push(new RoundedBoxGeometry(.058,door.height-.02,.045,1,.012)
                .translate(edge*(width/2-.034),0,face*.071))
              rails.push(new RoundedBoxGeometry(width-.10,.07,.045,1,.012)
                .translate(0,edge*(door.height/2-.05),face*.071))
              inserts.push(new RoundedBoxGeometry(width-.17,door.height*.5-.14,.032,1,.014)
                .translate(0,edge*door.height*.247,face*.061))
            }
          }
          for (const [pieces,mat] of [[rails,steel],[inserts,metal(0x899591,.56,.28)]] as const) {
            group.add(new T.Mesh(mergeGeometries(pieces),mat))
            pieces.forEach(piece=>piece.dispose())
          }
        }
        box(group, [door.width * 0.46, 0.14, 0.02], [0, 0, cassette ? -0.083 : -0.068], trim)
        if (cassette) {
          const lamps = [-1,1].flatMap(face => [-1,1].map(row =>
            new T.BoxGeometry(.025,.14,.012).translate(-sign*door.width*.18,row*.12,face*.083)))
          group.add(new T.Mesh(mergeGeometries(lamps),amber))
          lamps.forEach(piece=>piece.dispose())
        } else {
          box(group, [0.05, door.height * 0.88, 0.02], [-sign * door.width * 0.21, 0, -0.068], amber)
        }
      } else {
        box(group, [door.width / 2, door.height, 0.09], [0, 0, -0.084], trim)
        // Two chamfered face plates expose the recessed gasket at the leaf seam.
        const enamel = metal(0xa9b4b1, 0.42, 0.46)
        const split = door.height * 0.13
        for (const [bottom, top] of [[-door.height / 2, split - 0.011], [split + 0.011, door.height / 2]]) {
          const plate = new T.Mesh(new RoundedBoxGeometry(door.width / 2 - 0.018, top-bottom,
            0.036, 2, 0.014), enamel)
          plate.position.set(0, (bottom+top)/2, -0.028)
          group.add(plate)
        }
        for (let j = 0; j < 3; j++)
          box(group, [0.037, 0.19, 0.004], [-sign * door.width * 0.206, -0.40+j*0.23, -0.007], lockLight)
      }
      return group
    })
    if (door.alcoveDepth) {
      const light = new T.PointLight(0xffe7a2, 7, 5)
      light.position.set(0, door.height * 0.8, -door.alcoveDepth * 0.7)
      frame.add(light)
      box(frame, [door.width * 0.75, 0.2, 0.04], [0, 2, -door.alcoveDepth + 0.02], lamp)
    }
    return { door, leaves, lockLight }
  })
  // Animated Aperture Antlines: dotted cyan strips that surge with directional amber pulses when powered.
  const wires = [...l.doors, ...l.fizzlers, ...(l.bridges ?? []), ...(l.funnels ?? [])].flatMap((d) =>
    (d.wires ?? []).map(({ points, buttonId }) => {
      const antlineMat = new T.ShaderMaterial({
        uniforms: { time: { value: 0 }, power: { value: 0 } },
        vertexShader: `varying float along;
          void main(){
            along = uv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`,
        fragmentShader: `uniform float time, power; varying float along;
          void main(){
            float cell = fract(along * 7.5);
            float bead = smoothstep(.08, .22, cell) * (1. - smoothstep(.62, .76, cell));
            float travel = .5 + .5 * sin(along * 4.2 - time * 11.5);
            float surge = pow(travel, 4.0) * power;
            vec3 offCol = vec3(.06, .16, .20) + vec3(.16, .68, .82) * bead * (.82 + .12 * sin(time * 2.2 - along * 1.5));
            vec3 onCol  = vec3(.22, .12, .04) + vec3(1.55, .86, .16) * bead * (.95 + .85 * surge) + vec3(.75, .52, .18) * surge * bead;
            gl_FragColor = vec4(mix(offCol, onCol, power), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
      let cursor = 0
      const segGeos: T.BufferGeometry[] = []
      const upVec = new T.Vector3(0, 1, 0)
      const segMat = new T.Matrix4()
      const segPos = new T.Vector3()
      const segQuat = new T.Quaternion()
      const segScale = new T.Vector3(1, 1, 1)
      points.slice(1).forEach((end, i) => {
        const a = new T.Vector3(...points[i]),
          v = new T.Vector3(...end).sub(a),
          len = v.length()
        if (len < 1e-4) return
        const geo = new T.CylinderGeometry(0.026, 0.026, len, 8)
        const uv = geo.attributes.uv
        for (let k = 0; k < uv.count; k++) uv.setY(k, cursor + uv.getY(k) * len)
        cursor += len
        segPos.copy(a).addScaledVector(v, 0.5)
        segQuat.setFromUnitVectors(upVec, v.normalize())
        segMat.compose(segPos, segQuat, segScale)
        geo.applyMatrix4(segMat)
        segGeos.push(geo)
      })
      if (segGeos.length) {
        const mergedWire = segGeos.length === 1 ? segGeos[0] : mergeGeometries(segGeos)
        if (segGeos.length > 1) segGeos.forEach((g) => g.dispose())
        if (mergedWire) scene.add(new T.Mesh(mergedWire, antlineMat))
      }
      const end = points.at(-1)
      let indicator: T.ShaderMaterial | undefined
      if (end && 'kind' in d && d.kind === 'chamberlock') {
        const size = d.rotation ? [0.06, 0.28, 0.28] : [0.28, 0.28, 0.06]
        box(scene, size, end, steel)
        indicator = new T.ShaderMaterial({
          uniforms: { power: { value: 0 } },
          vertexShader: `varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: `uniform float power; varying vec2 p;
            float seg(vec2 pt, vec2 a, vec2 b){
              vec2 pa = pt - a, ba = b - a;
              float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
              return length(pa - ba * h);
            }
            void main(){
              float ring = smoothstep(.86, .78, max(abs(p.x), abs(p.y)));
              float dX = min(seg(p, vec2(-.44,-.44), vec2(.44,.44)), seg(p, vec2(-.44,.44), vec2(.44,-.44)));
              float dCheck = min(seg(p, vec2(-.46,-.04), vec2(-.10,-.40)), seg(p, vec2(-.10,-.40), vec2(.48,.38)));
              float xMask = 1. - smoothstep(.07, .12, dX);
              float cMask = 1. - smoothstep(.07, .12, dCheck);
              vec3 bg = mix(vec3(.03, .08, .10), vec3(.10, .06, .02), power);
              vec3 glyph = mix(vec3(.22, .95, 1.15) * xMask, vec3(2.1, 1.32, .28) * cMask, power);
              gl_FragColor = vec4((bg + glyph) * ring + vec3(.10, .14, .16) * (1. - ring), 1.);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
        })
        const face = new T.Mesh(new T.PlaneGeometry(0.21, 0.21), indicator)
        face.position.fromArray(end)
        if (d.rotation) {
          face.rotation.y = end[0] > l.room.max[0] * 0.5 ? -Math.PI / 2 : Math.PI / 2
          face.position.x += end[0] > l.room.max[0] * 0.5 ? -0.036 : 0.036
        } else {
          face.position.z += 0.036
        }
        scene.add(face)
      }
      const inverter = 'inverted' in d && d.inverted ? d : undefined
      const output = inverter && end ? emit(0x51838a) : undefined
      if (output && end) {
        const lamp = new T.Mesh(new T.SphereGeometry(.09, 12, 8), output)
        lamp.position.fromArray(end)
        scene.add(lamp)
      }
      return { antlineMat, indicator, buttonId, inverter, output }
    }),
  )
  finishPuzzleProp(assets.cube)
  finishPuzzleProp(assets.button)
  const buttons = l.buttons.map((b) => {
    const base = assets.button.clone()
    base.position.fromArray(b.center)
    base.scale.set(b.radius / 0.9, 1, b.radius / 0.9)
    scene.add(base)
    const plunger = base.getObjectByName('Plunger')!
    const halo = base.getObjectByName('Status')!
    halo.traverse((n) => {
      if (n instanceof T.Mesh) n.material = n.material.clone()
    })
    return { id: b.id, plunger, rest: plunger.position.y, halo }
  })
  const fields = l.fizzlers.map((field) => {
    const material = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, power: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v; uniform float time,power;
      float hash(vec2 cell) {return fract(sin(dot(cell,vec2(12.9898,78.233)))*4375.54);}
      void main(){
        float strand = .5+.5*sin(v.x*67.+1.3*sin(v.y*12.-time*.8));
        float rim = exp(-min(v.x,1.-v.x)*12.);
        vec2 cells = vec2(v.x*16.,v.y*39.-time*.72);
        vec2 seed = floor(cells);
        vec2 xy = fract(cells)-(.22+.56*vec2(hash(seed),hash(seed+7.)));
        float dust = (1.-smoothstep(.028,.092,length(xy*vec2(1.,.70))))*smoothstep(.72,.99,hash(seed+14.));
        gl_FragColor=vec4(mix(vec3(.08,.58,.77),vec3(.51,1.17,1.42),dust+rim*.35),
          (.058+.034*strand+.20*rim+.55*dust)*power);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    const frame = new T.Group()
    frame.name = 'EmancipationGrill'
    frame.position.fromArray(field.center)
    if (field.rotation) frame.quaternion.fromArray(field.rotation)
    scene.add(frame)
    const rows = Math.max(1, Math.round(field.size[1] / 1.5))
    const pitch = field.size[1] / rows
    const prototype = assets.pylon!
    prototype.updateMatrixWorld(true)
    const leds: T.MeshStandardMaterial[] = []
    const mount = new T.Object3D(), matrix = new T.Matrix4()
    prototype.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      let mat = node.material
      if (mat.name.startsWith('Plasma')) {
        mat = mat.clone()
        leds.push(mat)
      }
      const stack = new T.InstancedMesh(node.geometry, mat, 2 * rows)
      let index = 0
      for (const sign of [-1,1]) for (let i = 0; i < rows; i++) {
        mount.position.set(0, (i+.5)*pitch-field.size[1]/2, sign*field.size[2]/2)
        mount.rotation.y = sign === 1 ? Math.PI : 0
        mount.scale.y = pitch/1.5
        mount.updateMatrix()
        stack.setMatrixAt(index++,matrix.multiplyMatrices(mount.matrix,node.matrixWorld))
      }
      stack.castShadow = stack.receiveShadow = true
      frame.add(stack)
    })
    const sheet = new T.Mesh(new T.PlaneGeometry(field.size[2], field.size[1]), material)
    sheet.rotation.y = Math.PI / 2
    sheet.castShadow = false
    frame.add(sheet)
    return { material, sheet, field, leds }
  })
  const blob = texture((c, w, h) => {
    const grad = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grad.addColorStop(0, 'rgba(18,22,21,.6)')
    grad.addColorStop(1, 'rgba(18,22,21,0)')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
  })
  if (l.id === 'chamber01') {
    const paint = metal(0xddd4b7, 0.94, 0)
    for (const spec of l.cubes) {
      const [x, , z] = spec.spawn
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          box(scene, [0.48, 0.006, 0.045], [x + sx * 0.83, 0.006, z + sz * 1.07], paint)
          box(scene, [0.045, 0.006, 0.48], [x + sx * 1.07, 0.006, z + sz * 0.83], paint)
        }
    }
  }
  // Batch stationary opaque parts by cutaway visibility and material across repeated portal passes.
  const batches = new Map<string, T.Mesh[]>()
  scene.updateMatrixWorld(true)
  const center = new T.Vector3()
  for (const root of scene.children) {
    const visibility = cutawayWalls.has(root.name) ? root.name : ''
    function collect(child: T.Object3D) {
      if (!(child instanceof T.Mesh) || child instanceof T.InstancedMesh || child.children.length ||
          !child.visible || Array.isArray(child.material) || child.material.transparent) return
      const g = child.geometry as T.BufferGeometry
      g.computeBoundingSphere()
      center.copy(g.boundingSphere!.center).applyMatrix4(child.matrixWorld)
      const key = [visibility, child.material.uuid, child.castShadow, child.receiveShadow,
        child.renderOrder, child.layers.mask, Math.floor(center.x/8), Math.floor(center.z/8),
        !!g.index,Object.keys(g.attributes).sort().join(',')].join('/')
      const batch = batches.get(key) ?? []
      batch.push(child)
      batches.set(key, batch)
    }
    if (staticRoots.has(root)) root.traverse(collect)
    else collect(root)
  }
  for (const [key,batch] of batches) {
    if (batch.length < 2) continue
    const geometries = batch.map(mesh => {
      const geo = mesh.geometry.clone() as T.BufferGeometry
      // glTF stores positions and normals in normalized integers. World-space
      // translations must be applied after decoding or they clamp at one metre.
      for (const name of Object.keys(geo.attributes)) {
        const attr = geo.getAttribute(name)
        if (!attr || !attr.normalized) continue
        const decoded = new Float32Array(attr.count * attr.itemSize)
        for (let i=0;i<attr.count;i++) for (let k=0;k<attr.itemSize;k++)
          decoded[i*attr.itemSize+k] = attr.getComponent(i,k)
        geo.setAttribute(name,new T.BufferAttribute(decoded,attr.itemSize))
      }
      return geo.applyMatrix4(mesh.matrixWorld)
    })
    const merged = mergeGeometries(geometries)
    geometries.forEach(g => g.dispose())
    if (!merged) continue
    const first = batch[0], mesh = new T.Mesh(merged, first.material)
    mesh.name = key.split('/')[0]
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.layers.mask = first.layers.mask
    mesh.renderOrder = first.renderOrder
    scene.add(mesh)
    for (const part of batch) {
      part.removeFromParent()
      part.geometry.dispose()
    }
  }
  const contactShadows = new T.Group()
  scene.add(contactShadows)
  function contact(radius: number, opacity: number) {
    const mesh = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2),
      new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity }))
    mesh.rotation.x = -Math.PI / 2
    contactShadows.add(mesh)
    return mesh
  }
  for (const b of l.buttons)
    contact(b.radius * 1.45, .65).position.fromArray(b.center).y += .009
  const playerShadow = contact(.64, .45)
  const cubes = l.cubes.map((spec) => {
    const cube = (spec.kind === 'prism' ? assets.prism! : assets.cube).clone(),
      s = spec.size
    cube.scale.setScalar(s / 0.85)
    scene.add(cube)
    let status: T.MeshStandardMaterial | undefined
    let guide: T.Mesh<T.TorusGeometry,T.MeshBasicMaterial> | undefined
    const petals: { joint: T.Object3D; axis: T.Vector3 }[] = []
    if (spec.dropper) {
      const mount = assets.dropper!.clone()
      const [x,y,z] = spec.dropper
      const roof = l.walls.find(w => !w.rotation && Math.abs(w.center[1] - w.size[1]/2 - y) < .02
        && Math.abs(x-w.center[0]) <= w.size[0]/2 && Math.abs(z-w.center[2]) <= w.size[2]/2)
      mount.name = roof?.id ?? 'ceiling'
      mount.position.set(x, roof ? y : l.room.max[1], z)
      const ring = mount.getObjectByName('Status') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      status = ring.material = ring.material.clone()
      for (let j = 0; j < 8; j++) {
        const angle = j * Math.PI / 4
        petals.push({ joint: mount.getObjectByName('Petal_' + j)!,
          axis: new T.Vector3(-Math.sin(angle), 0, -Math.cos(angle)) })
      }
      guide = new T.Mesh(new T.TorusGeometry(.66,.024,8,48),new T.MeshBasicMaterial({
        color: new T.Color(3.1,1.42,.24), transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      }))
      guide.rotation.x = Math.PI / 2
      mount.add(guide)
      scene.add(mount)
    }
    const shadow = new T.Mesh(
      new T.PlaneGeometry(s * 1.45, s * 1.45),
      new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }),
    )
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow)
    const clone = cube.clone(true)
    scene.add(clone)
    const planes = [new T.Plane(), new T.Plane()]
    for (const [i, body] of [cube, clone].entries())
      body.traverse((child) => {
        if (child instanceof T.Mesh) {
          child.material = child.material.clone()
          child.material.clippingPlanes = [planes[i]]
          child.material.clipShadows = true
        }
      })
    return { cube, s, clone, planes, shadow, status, guide, petals }
  })
  const updateTransport = transportFixtures(scene, l, assets)
  // The optics model and its animated lens share a scale. Fit both above the
  // local deck while keeping the surveyed optical disk in the simulation.
  const socketExtent = assets.socket
    ? Math.max(.43, -new T.Box3().setFromObject(assets.socket).min.y) : .43
  const visualSockets = l.receptacles?.map(socket => {
    const [x,y,z] = socket.center
    let floor = l.room.min[1]
    for (const wall of l.walls) {
      const top = wall.center[1] + wall.size[1]/2
      if (!wall.rotation && top < y && Math.abs(x-wall.center[0]) <= wall.size[0]/2
        && Math.abs(z-wall.center[2]) <= wall.size[2]/2) floor = Math.max(floor, top)
    }
    const radius = Math.min(socket.radius, (y-floor-.02)*.24/socketExtent)
    return { ...socket, radius }
  })
  const updateLasers = laserFixtures(scene, { ...l, receptacles: visualSockets }, assets)
  const shadowPoses = cubes.map(() => ({ position: new T.Vector3(Infinity,0,0), rotation: new T.Quaternion() }))
  const lastPlayerShadowPos = new T.Vector3(Infinity, 0, 0)
  let lastBridgeCount = -1
  const shadowDoors = new Map<string, number>()
  const eyePoint = new T.Vector3(), normalAxis = new T.Vector3(), zAxis = new T.Vector3(0,0,1)
  const groundUp = new T.Vector3(0,1,0), delta = new T.Vector3(), localN = new T.Vector3()
  const rotation = new T.Quaternion(), tangent = new T.Vector3()
  let lastRoomTime = performance.now() / 1000
  return (physics: ChamberPhysics, alpha = 1, desktopPlay = false) => {
    let moved = false
    const bridgesChanged = physics.bridges.segments.length !== lastBridgeCount
    lastBridgeCount = physics.bridges.segments.length
    const eye = physics.eye(eyePoint)
    track(eye)
    contactShadows.visible = desktopPlay
    if (desktopPlay && (bridgesChanged || eye.distanceToSquared(lastPlayerShadowPos) > 1e-5)) {
      lastPlayerShadowPos.copy(eye)
      const hit = physics.shadowHit(eye)
      playerShadow.visible = !!hit
      if (hit) {
        playerShadow.position.copy(eye)
        playerShadow.position.y += .009 - hit.timeOfImpact
        playerShadow.quaternion.setFromUnitVectors(zAxis, normalAxis.copy(hit.normal))
        playerShadow.material.opacity = .58 * Math.max(0, 1 - hit.timeOfImpact / 3)
      }
    }
    updateTransport(physics)
    updateLasers(physics)
    cubes.forEach(({ cube, s, clone, planes, shadow, status, guide, petals }, i) => {
      const state = physics.cubes[i]
      if (status && guide) {
        const age = state.dropAge
        status.emissive.setHex(age < 1.25 ? 0xff9c20 : 0x32d9e9)
        status.emissiveIntensity = age < 1.25 ? 1.8 + Math.cos(age * 12) : 1.2
        const release = T.MathUtils.smoothstep(age,0,.11)*(1-T.MathUtils.smoothstep(age,.37,.94))
        const descent = Math.min(1,age/.45)
        guide.visible = descent < 1
        guide.position.y = -.14 - .94*descent
        guide.material.opacity = Math.sin(Math.PI*descent)
        for (const { joint, axis } of petals) joint.quaternion.setFromAxisAngle(axis, -0.44 * release)
      }
      cube.position.copy(state.previous).lerp(state.body.translation(), alpha)
      cube.quaternion.copy(state.rotation).slerp(rotation.copy(state.body.rotation()), alpha).normalize()
      const pose = shadowPoses[i]
      const cubeMoved = pose.position.distanceToSquared(cube.position) > 1e-8 || 1-Math.abs(pose.rotation.dot(cube.quaternion)) > 1e-7
      if (cubeMoved) {
        pose.position.copy(cube.position)
        pose.rotation.copy(cube.quaternion)
        moved = true
      }
      clone.visible = false
      planes[0].set(groundUp, 100)
      const { blue, red } = physics.gates
      if (blue && red)
        for (const [entry, exit] of [
          [blue, red],
          [red, blue],
        ]) {
          delta.subVectors(cube.position,entry.center)
          const n = normalAxis.fromArray(entry.panel.normal)
          localN.copy(n).applyQuaternion(rotation.copy(cube.quaternion).invert())
          const extent = (s * (Math.abs(localN.x) + Math.abs(localN.y) + Math.abs(localN.z))) / 2
          if (
            Math.abs(distance(cube.position, entry)) > extent ||
            Math.hypot(
              delta.dot(tangent.fromArray(entry.panel.right)) / RX,
              delta.dot(tangent.fromArray(entry.panel.up)) / RY,
            ) > 1
          )
            continue
          clone.visible = true
          planes[0].setFromNormalAndCoplanarPoint(n, entry.center)
          planes[1].setFromNormalAndCoplanarPoint(tangent.fromArray(exit.panel.normal), exit.center)
          cube.updateMatrix()
          transfer(entry, exit).multiply(cube.matrix).decompose(clone.position, clone.quaternion, clone.scale)
          break
        }
      if (cubeMoved || bridgesChanged) {
        const hit = physics.shadowHit(cube.position, state)
        shadow.visible = !!hit
        if (hit) {
          const normal = normalAxis.copy(hit.normal)
          shadow.position.copy(cube.position)
          shadow.position.y -= hit.timeOfImpact
          shadow.position.addScaledVector(normal, 0.006)
          shadow.quaternion.setFromUnitVectors(zAxis, normal)
          shadow.material.opacity = Math.max(0, 1.15 - hit.timeOfImpact * 0.4)
        }
      }
    })
    const now = performance.now() / 1000
    const frameDt = Math.min(0.1, Math.max(0.001, now - lastRoomTime))
    lastRoomTime = now
    for (const { id, plunger, rest, halo } of buttons) {
      const pressed = !!physics.buttons.get(id)
      plunger.position.y = T.MathUtils.damp(plunger.position.y, rest - (pressed ? 0.051 : 0), 22, frameDt)
      halo.traverse((n) => {
        if (n instanceof T.Mesh) n.material.emissive.setHex(pressed ? 0xffae35 : 0x36a7bc)
      })
    }
    for (const { antlineMat, indicator, buttonId, inverter, output } of wires) {
      const targetPower = physics.buttons.get(buttonId) ? 1 : 0
      antlineMat.uniforms.time.value = now
      antlineMat.uniforms.power.value = T.MathUtils.damp(antlineMat.uniforms.power.value, targetPower, 14, frameDt)
      if (indicator) indicator.uniforms.power.value = antlineMat.uniforms.power.value
      if (inverter && output)
        output.color.setHex(circuitPowered(inverter, physics.buttons) ? 0xffba38 : 0x51838a).multiplyScalar(2)
    }
    for (const { door, leaves, lockLight } of doorViews) {
      const open = physics.doors.get(door.id)!
      const doorChanged = open !== shadowDoors.get(door.id)
      if (doorChanged) {
        moved = true
        shadowDoors.set(door.id, open)
      }
      lockLight.color.setHex(open > 0.01 ? 0x73eddb : 0xffaf49).multiplyScalar(1.6)
      if (doorChanged) leaves.forEach((leaf, i) => leaf.position.copy(leafPosition(door, i, open)))
    }
    for (const {material, sheet, field, leds} of fields) {
      const dt = Math.min(.1, now - material.uniforms.time.value)
      material.uniforms.time.value = now
      const power = material.uniforms.power
      power.value = T.MathUtils.damp(power.value, Number(physics.fieldActive(field)), 10, dt)
      sheet.visible = power.value > .002
      for (const led of leds) {
        led.emissiveIntensity = .08 + power.value * 1.92
        led.color.setScalar(.25 + power.value*.75)
      }
    }
    return moved
  }
}
