import * as T from 'three'

export function makeGun(environment: T.Texture, gun: T.Group, samples: number[][]) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.015, 5)
  scene.environment = environment
  scene.environmentIntensity = 0.72
  scene.add(camera)
  gun.scale.setScalar(0.86)
  camera.add(gun)
  const blue = new T.Color('#22b8ff'), orange = new T.Color('#ff5a1f')
  const tint = blue.clone()
  const plasma = new Set<T.MeshStandardMaterial>()
  const field = new T.ShaderMaterial({
    uniforms: { tint: { value: tint }, clock: { value: 0 }, flare: { value: 0 }, power: { value: 1 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec3 local;
      varying vec3 viewNormal;
      varying vec3 viewDir;
      void main() {
        local = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        viewNormal = normalMatrix * normal;
        viewDir = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float clock, flare, power;
      varying vec3 local, viewNormal, viewDir;
      float strand(float phase, float width) {
        return exp(-width * (1. - cos(phase)));
      }
      void main() {
        float a = length(local.xy)>1e-4 ? atan(local.y, local.x) : 0.;
        float z = -local.z;
        float phase = 2. * a + 68. * z - clock * 3.1;
        float winding = phase + .7 * sin(z * 47. + clock * 1.7);
        float arc = strand(winding, 12.);
        float echo = strand(3. * a - z * 94. + clock * 2.2, 24.);
        float center = pow(max(0., abs(dot(viewDir/max(length(viewDir),1e-4), viewNormal/max(length(viewNormal),1e-4)))), 6.);
        float energy = .22 + .82 * center + 2.1 * arc + .72 * echo;
        vec3 glow = tint * energy + vec3(.32) * pow(max(0.,arc), 6.) * (.32 + flare);
        gl_FragColor = vec4((glow + vec3(1.4 * flare * arc)) * power * (1. + flare * 2.), .40 + .48 * arc);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x506474,
    transparent: true,
    opacity: 0.24,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.055,
    ior: 1.5,
    depthWrite: false,
    envMapIntensity: 1.5,
  })
  gun.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    const material = node.material as T.MeshStandardMaterial
    if (material.name === 'Plasma') plasma.add(material)
    if (material.name === 'Quartz') {
      node.material = glass
      node.renderOrder = 2
    }
    if (material.name === 'Plasma field') {
      node.material = field
      node.renderOrder = 1
    }
    // The glTF carries the baked quarter-gloss roughness map and coat extension.
    if (material.name === 'Pearl' && material instanceof T.MeshPhysicalMaterial) {
      material.clearcoat = 0.52
      material.clearcoatRoughness = 0.18
    }
  })
  const mouth = gun.getObjectByName('MuzzleSocket')!
  const barrel = ['Nozzle','MuzzleLip','Aperture','Bore','MuzzleSocket'].map(name => {
    const part = gun.getObjectByName(name)!
    return { part, rest: part.position.z }
  })
  const segments = 24
  const beamMaterial = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { tint: { value: tint } },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 tint;varying vec2 vUv;
      void main(){float d=abs(vUv.y*2.-1.);
        gl_FragColor=vec4(tint*2.4+vec3(2.2)*exp(-9.*d),pow(max(0.,1.-d),2.)*.68);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const claws = Array.from({ length: 3 }, (_, i) => {
    const tip = gun.getObjectByName('PlasmaTip_' + i)!
    const claw = gun.getObjectByName('Claw_' + i)!
    const angle = Math.atan2(claw.position.y, claw.position.x)
    const axis = new T.Vector3(-Math.sin(angle), Math.cos(angle), 0)
    const geo = new T.BufferGeometry()
    const uv = [],
      indices = []
    // Each contact has a perimeter ribbon and a thinner branch to the emitter.
    for (let strip = 0; strip < 2; strip++) for (let j = 0; j <= segments; j++) {
      uv.push(j / segments, 0, j / segments, 1)
      const k = (strip * (segments + 1) + j) * 2
      if (j < segments) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    const positions = new T.Float32BufferAttribute((segments + 1) * 12, 3).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position', positions)
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const ribbon = new T.Mesh(geo, beamMaterial)
    ribbon.frustumCulled = false
    scene.add(ribbon)
    return { claw, angle, tip, axis, ribbon, positions, next: (i+1)%3 }
  })
  const fill = new T.HemisphereLight(0xfefff8, 0x666d73, .8)
  scene.add(fill)
  const light = new T.DirectionalLight(0xe8f2ff, 1.38)
  light.position.set(-2, 4, 1)
  scene.add(light)
  const center = new T.Vector3()
  const curve = new T.QuadraticBezierCurve3()
  const point = new T.Vector3(), side = new T.Vector3()
  const firstEdge = new T.Vector3(), lastEdge = new T.Vector3()
  let target = blue
  const flash = new T.PointLight(0xffffff, 0, .8)
  flash.position.set(0, .075, .079)
  mouth.add(flash)
  const emitter = new T.Vector3()
  let twist = 0, drawAge = 0, sprintTuck = 0, primeBlend = 0, funnelBlend = 0
  let shotAge = 2, rejectAge = 2, landAge = 2, landStrength = 0, lift = 0, fallTilt = 0,
    time = 0,
    lagX = 0,
    lagY = 0,
    spread = 0
  const warnColor = new T.Color('#ff3b22')
  const liveTint = new T.Color()
  return {
    draw() {
      drawAge = lift = fallTilt = sprintTuck = spread = primeBlend = funnelBlend = lagX = lagY = 0
      shotAge = rejectAge = landAge = 2
      landStrength = 0
    },
    fire(red: boolean) {
      shotAge = 0
      twist = Math.random() * 2 - 1
      target = red ? orange : blue
      tint.copy(target)
    },
    reject() {
      rejectAge = 0
      twist = Math.random() * 2 - 1
    },
    land(speed: number) {
      landAge = 0
      landStrength = T.MathUtils.clamp((speed - 2) / 10, 0.15, 1)
    },
    scene,
    camera,
    turn(dx: number, dy: number) {
      lagX = T.MathUtils.clamp(lagX + dx * 0.00045, -0.07, 0.07)
      lagY = T.MathUtils.clamp(lagY + dy * 0.0004, -0.05, 0.05)
    },
    muzzle(eye: T.PerspectiveCamera) {
      camera.updateMatrixWorld()
      mouth.getWorldPosition(emitter)
      // Convert viewmodel coordinates to the eye FOV while retaining mouth depth.
      const fovRatio = camera.projectionMatrix.elements[5] / eye.projectionMatrix.elements[5]
      emitter.x *= fovRatio
      emitter.y *= fovRatio
      return eye.localToWorld(emitter)
    },
    update(
      eye: T.PerspectiveCamera,
      dt: number,
      stride: number,
      speed: number,
      verticalVelocity: number, landingDip: number, sprint: number, crouch: number,
      held: boolean,
      cube: T.Vector3,
      samplePoint: { x: number, y: number, z: number },
      primed = false,
      inFunnel = false,
    ) {
      // The viewmodel camera is fixed. Rotate probe sampling into the eye's world frame.
      scene.environmentRotation.set(-eye.rotation.x, -eye.rotation.y, -eye.rotation.z, eye.rotation.order)
      if (samples.length) {
        let sum = 0, red = 0, green = 0, blue = 0
        for (const [x,y,z,r,g,b] of samples) {
          const weight = 1 / (.28+(samplePoint.x-x)**2+(samplePoint.y-y)**2+(samplePoint.z-z)**2)**2
          sum += weight
          red += r*weight
          green += g*weight
          blue += b*weight
        }
        fill.color.setRGB(red/sum,green/sum,blue/sum)
        const energy = Math.min(1.3,(red+green+blue)/(3*sum))
        light.intensity = .18 + .72*energy
        scene.environmentIntensity = .14 + .52*energy
      }
      time += dt
      if (camera.aspect !== eye.aspect) {
        camera.aspect = eye.aspect
        camera.updateProjectionMatrix()
      }
      drawAge += dt
      const folded = 1 - T.MathUtils.smootherstep(drawAge, 0, .45)
      const power = .12 + .88 * T.MathUtils.smoothstep(drawAge, .08, .43)
      sprintTuck = T.MathUtils.damp(sprintTuck, sprint * (1 - crouch), 9, dt)
      primeBlend = T.MathUtils.damp(primeBlend, primed && !held ? 1 : 0, 12, dt)
      funnelBlend = T.MathUtils.damp(funnelBlend, inFunnel ? 1 : 0, 6, dt)
      shotAge += dt
      rejectAge += dt
      landAge += dt
      const kick = Math.exp(-shotAge*14)*Math.sin(shotAge*37+.35)
      const slide = Math.exp(-shotAge*9)*Math.sin(shotAge*30-.3)
      const rejectStutter = Math.exp(-rejectAge * 18) * Math.sin(rejectAge * 64)
      const rejectFlash = Math.exp(-rejectAge * 11)
      const landShudder = landStrength * Math.exp(-landAge * 16) * Math.sin(landAge * 44)
      const ignition = Math.exp(-shotAge*16)
      const surge = Math.exp(-shotAge * 8)
      const targetLift = T.MathUtils.clamp(-verticalVelocity * .0048, -.036, .048)
      lift = T.MathUtils.damp(lift, targetLift, 11, dt)
      const targetFallTilt = verticalVelocity < -3.5 ? T.MathUtils.clamp((-verticalVelocity - 3.5) * .014, 0, .14) : 0
      fallTilt = T.MathUtils.damp(fallTilt, targetFallTilt, 8, dt)
      for (const {part,rest} of barrel) part.position.z = rest + kick*.024 + slide*.045 - rejectStutter*.014
      flash.color.copy(rejectFlash > 0.2 ? warnColor : target)
      flash.intensity = Math.max(ignition > .01 ? ignition * 1.25 : 0, rejectFlash * 0.85)
      tint.lerp(target, 1 - Math.exp(-dt * 24))
      liveTint.copy(tint).lerp(warnColor, rejectFlash * 0.65)
      field.uniforms.tint.value.copy(liveTint)
      field.uniforms.clock.value += dt * (1 + surge * 15 + primeBlend * 1.4 + (held ? 1.8 : 0))
      field.uniforms.flare.value = Math.max(surge, primeBlend * 0.25, rejectFlash * 0.5)
      field.uniforms.power.value = power * (1 + primeBlend * 0.22 + (held ? 0.25 : 0))
      for (const material of plasma) {
        material.emissive.copy(liveTint)
        material.color.copy(liveTint)
        material.emissiveIntensity = power * (.90 + primeBlend * .35 + (held ? .4 : 0) + surge * 4.5 + rejectFlash * 1.6)
      }
      lagX *= Math.exp(-dt * 11)
      lagY *= Math.exp(-dt * 11)
      spread = T.MathUtils.damp(spread, held ? 1 : 0, 10, dt)
      const narrow = Math.max(0, 1 - eye.aspect)
      gun.scale.setScalar(0.86 * (1 - narrow * 0.32))
      const strideX = Math.sin(stride) * speed
      const strideY = Math.sin(stride * 2) * speed
      const floatX = funnelBlend * Math.sin(time * 1.8) * 0.011
      const floatY = funnelBlend * Math.cos(time * 1.35) * 0.014
      const restY = -.192 - narrow * .048 + Math.sin(time * 1.6) * .0022 + floatY
      gun.position.set(
        (.151 + .05 * spread) * eye.aspect + strideX * .0028 - .034 * sprintTuck - .012 * crouch + rejectStutter * .014 + floatX,
        restY + lift + landingDip * .82 - folded * .35 - sprintTuck * .033 - crouch * .016 - spread * .008 + strideY * .0010 - landShudder * .008,
        -.51 - narrow * .24 + kick * .138 + folded * .09 + Math.abs(rejectStutter) * .025,
      )
      const recoilRoll = kick * (.052 + twist * .07) + rejectStutter * (.06 + twist * .04)
      const idleRoll = .008 * Math.sin(time * 1.25) + .006 * speed * Math.cos(stride) + funnelBlend * .038 * Math.sin(time * 1.1)
      gun.rotation.set(
        .135 + kick * .25 + lagY - folded * .45 - sprintTuck * .13 + landingDip * .98 - fallTilt - landShudder * .06,
        .39 - spread * .10 + lagX + .17 * sprintTuck + rejectStutter * .05,
        -.08 - .21 * sprintTuck + .10 * crouch - folded * .29 + recoilRoll + idleRoll,
      )
      for (const { claw, axis, next } of claws) {
        const release = Math.max(0, shotAge - .095 - next * .012)
        const piston = Math.exp(-release * 27) * Math.cos(release * 38)
        const chatter = .027 * Math.sin(shotAge * 215 + next * 2) * Math.exp(-release * 40)
        const primeFlare = primeBlend * (0.14 + 0.015 * Math.sin(time * 4.5 + next * 2.1))
        const rejectClaw = rejectStutter * 0.14 * (next === 1 ? -1 : 1)
        const landClaw = landShudder * 0.12
        claw.quaternion.setFromAxisAngle(axis, folded * .26 - spread * .24 - primeFlare - piston * .54 - chatter + rejectClaw - landClaw)
      }
      camera.updateMatrixWorld(true)
      eye.updateMatrixWorld()
      const arcing = shotAge < .16
      if (!held && !arcing) {
        for (const { ribbon } of claws) ribbon.visible = false
        return
      }
      // Put contacts at the cube's depth and preserve its screen position across FOVs.
      center.copy(cube).applyMatrix4(eye.matrixWorldInverse)
      const fovRatio = eye.projectionMatrix.elements[5] / camera.projectionMatrix.elements[5]
      center.x *= fovRatio
      center.y *= fovRatio
      for (const { angle, tip, ribbon, positions, next } of claws) {
        ribbon.visible = arcing || center.z < -eye.near && center.z > -eye.far
        if (!ribbon.visible) continue
        ribbon.geometry.setDrawRange(0, segments * 6 * (arcing ? 2 : 1))
        for (let strip = 0; strip < (arcing ? 2 : 1); strip++) {
          tip.getWorldPosition(curve.v0)
          if (!arcing) {
            curve.v2.set(.13 * Math.cos(angle), .13 * Math.sin(angle), 0).add(center)
          } else if (strip === 0) {
            claws[next].tip.getWorldPosition(curve.v2)
          } else {
            curve.v2.set(.045 * Math.cos(angle), .045 * Math.sin(angle), .16)
            mouth.localToWorld(curve.v2)
          }
          const bend = curve.v1.lerpVectors(curve.v0, curve.v2, .5)
          if (strip === 1) {
            bend.set(.057 * Math.cos(angle + .8), .057 * Math.sin(angle + .8), 0)
            mouth.localToWorld(bend)
          } else {
            const bow = arcing ? .056 : .09
            bend.x += bow * Math.cos(angle) + .018 * Math.cos(angle + time * 2)
            bend.y += bow * Math.sin(angle) + .018 * Math.sin(angle + time * 2)
          }
          firstEdge.subVectors(bend, curve.v0)
          lastEdge.subVectors(curve.v2, bend)
          for (let j = 0; j <= segments; j++) {
            const t = j / segments
            curve.getPoint(t, point)
            if (arcing) {
              const envelope = .006 * Math.sin(t * Math.PI)
              const phase = j * 19.3 + Math.floor(shotAge * 52) * 2.7 + angle + strip
              point.y += envelope * Math.sin(phase * 1.8)
              point.x += envelope * Math.sin(phase)
            }
            side
              .lerpVectors(firstEdge, lastEdge, t)
              .cross(point)
              .normalize()
              .multiplyScalar((strip ? .48 : 1) * (.002 + .005 * Math.sin(Math.PI * t)))
            const index = 2 * (strip * (segments + 1) + j)
            positions.setXYZ(index, point.x - side.x, point.y - side.y, point.z - side.z)
            positions.setXYZ(index + 1, point.x + side.x, point.y + side.y, point.z + side.z)
          }
        }
        positions.needsUpdate = true
      }
    },
  }
}
