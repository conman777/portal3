import * as T from 'three'
import type { Chamber, Point } from '../levels/schema'
import { BEAM_RADIUS, MAX_BEAM_SEGMENTS, type ChamberPhysics } from '../physics/chamber'
import type { Assets } from './assets'

export function laserFixtures(scene: T.Scene, level: Chamber, assets: Assets) {
  if (!level.lasers?.length && !level.receptacles?.length && !level.relays?.length && !level.pedestals?.length) return () => {}
  const up = new T.Vector3(0, 1, 0)
  const normal = new T.Vector3(0, 0, 1)
  function socket(center: Point, axis: Point, radius: number, emitter: boolean) {
    const frame = (emitter ? assets.laser! : assets.socket!).clone()
    frame.position.fromArray(center)
    frame.quaternion.setFromUnitVectors(normal, new T.Vector3(...axis))
    frame.scale.set(radius / 0.24, radius / 0.24, 1)
    if (axis[0] > 0.99) frame.name = 'left'
    if (axis[2] < -0.99) frame.name = 'south'
    scene.add(frame)
    const ring = frame.getObjectByName('Status') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    if (!emitter) ring.material = ring.material.clone()
    return { ring, frame }
  }
  for (const laser of level.lasers ?? []) socket(laser.origin, laser.direction, 0.24, true)
  const sockets = (level.receptacles ?? []).map(s => {
    const { ring, frame } = socket(s.center, s.normal, s.radius, false)
    const optics = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { phase: { value: 0 }, power: { value: 0 }, burst: { value: 1 } },
      vertexShader: `varying vec2 p;
        void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 p; uniform float phase,power,burst;
        void main(){
          float r=length(p), a=r>.0001 ? atan(p.y,p.x) : 0.;
          float blades=smoothstep(.1,.72,cos(7.*a-phase-r*18.))
                     *smoothstep(.09,.14,r)*(1.-smoothstep(.29,.34,r));
          float halo=exp(-35.*abs(r-.54))*(.52+.12*sin(phase*.8));
          float lock=exp(-76.*abs(r-.55-.43*burst))*(1.-burst);
          gl_FragColor=vec4(2.7,1.18,.20,power*(blades+halo)+lock);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const lens = new T.Mesh(new T.PlaneGeometry(.86,.86),optics)
    lens.position.z = .024
    frame.add(lens)
    return { id: s.id, ring, lens, optics, powered: false }
  })
  function statusMaterial(model: T.Object3D, name: string) {
    const mesh = model.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    mesh.material = mesh.material.clone()
    return mesh.material
  }
  const relays = (level.relays ?? []).map(spec => {
    const model = assets.relay!.clone()
    model.position.fromArray(spec.center)
    model.scale.set(spec.radius/.25, (spec.height ?? 1)/.96, spec.radius/.25)
    scene.add(model)
    return { spec, crystal: model.getObjectByName('Crystal')!, ring: model.getObjectByName('Status')!,
      materials: ['Crystal','Status'].map(name => statusMaterial(model,name)) }
  })
  const pedestals = (level.pedestals ?? []).map(spec => {
    const model = assets.pedestal!.clone()
    model.position.fromArray(spec.center)
    model.quaternion.setFromUnitVectors(up, new T.Vector3(...(spec.normal ?? [0,1,0])).normalize())
    scene.add(model)
    return { spec, ticks: Array.from({length: 12}, (_,i) => statusMaterial(model,'Tick'+String(i).padStart(2,'0'))) }
  })
  const core = new T.MeshBasicMaterial({ color: new T.Color(5, 0.095, 0.16) })
  const haze = new T.MeshBasicMaterial({
    color: 0xff1533,
    transparent: true,
    opacity: 0.23,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const coreGeometry = new T.CylinderGeometry(.019,.019,1,10)
  const hazeGeometry = new T.CylinderGeometry(BEAM_RADIUS, BEAM_RADIUS, 1, 10)
  // Include the longest supported path through looping portals.
  const beams = Array.from({ length: (level.lasers?.length ?? 0) * MAX_BEAM_SEGMENTS }, () => {
    const beam = new T.Group()
    beam.add(new T.Mesh(coreGeometry,core),new T.Mesh(hazeGeometry,haze))
    beam.visible = false
    scene.add(beam)
    return beam
  })
  const spill = beams.length ? new T.PointLight(0xff1930,0,5.2) : null
  if (spill) scene.add(spill)
  const impactGeometry = new T.SphereGeometry(.045,10,8)
  const impactCore = new T.MeshBasicMaterial({color: new T.Color(8,2.1,.64)})
  const impacts = beams.map(() => {
    const spot = new T.Mesh(impactGeometry, impactCore)
    scene.add(spot)
    spot.visible = false
    return spot
  })
  const delta = new T.Vector3()
  let previous = performance.now()
  return (sim: ChamberPhysics) => {
    const now = performance.now(), dt = Math.min(.1,(now-previous)/1000)
    previous = now
    for (const {spec, crystal, ring, materials} of relays) {
      const power = sim.buttons.get(spec.id)
      if (power) {
        crystal.rotation.y += dt*3.5
        ring.rotation.y -= dt*2
      }
      for (const mat of materials) mat.emissive.setHex(power ? 0xffa72a : 0x297986).multiplyScalar(power ? 2.2 : .55)
    }
    for (const {spec, ticks} of pedestals) {
      const fraction = spec.duration === undefined ? Number(!!sim.buttons.get(spec.id)) : (sim.pedestalTimers.get(spec.id) ?? 0) / spec.duration
      ticks.forEach((mat,i) => mat.emissive.setHex(i < fraction*ticks.length ? 0xffa72a : 0x233f46))
    }
    for (const socket of sockets) {
      const active = !!sim.buttons.get(socket.id)
      const u = socket.optics.uniforms
      u.power.value = T.MathUtils.damp(u.power.value, Number(active), 9, dt)
      u.phase.value += dt * u.power.value * 16
      u.burst.value = active && !socket.powered ? 0 : Math.min(1,u.burst.value+dt*2.4)
      socket.lens.visible = u.power.value > .002 || u.burst.value < 1
      socket.powered = active
      socket.ring.material.emissive.setHex(active ? 0xffa12b : 0x883847).multiplyScalar(active ? 2.2 : 1)
    }
    if (spill) spill.intensity = 0
    beams.forEach((beam, i) => {
      const segment = sim.laserSegments[i]
      impacts[i].visible = !!segment?.sparks
      beam.visible = !!segment
      if (!segment) return
      delta.subVectors(segment.end,segment.start)
      beam.position.lerpVectors(segment.start,segment.end,.5)
      beam.scale.y = delta.length()
      beam.quaternion.setFromUnitVectors(up,delta.normalize())
      if (spill && segment.sparks) {
        impacts[i].position.copy(segment.sparks).addScaledVector(delta,-.035)
        spill.intensity = 13
        spill.position.copy(segment.sparks).addScaledVector(delta,-.21)
      }
    })
  }
}
