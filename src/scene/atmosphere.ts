import * as T from 'three'
import { observationBay } from './observation'
import type { Chamber } from '../levels/schema'
import type { ChamberPhysics, CoolantImpact } from '../physics/chamber'
import { RX, RY, type ColorKey, type Gate } from '../portal/math'

const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
const up = new T.Vector3(0, 1, 0)
const glow = `float glow(vec2 p){float r=dot(p,p);return exp(-3.*r)*(1.-smoothstep(.6,1.,r));}`

export function makeAtmosphere(scene: T.Scene, level: Chamber, desktop: boolean, cubeModel: T.Group) {
  const group = new T.Group()
  scene.add(group)
  const [x0, , z0] = level.room.min,
    [x1, h, z1] = level.room.max
  const fog = new T.FogExp2(
    level.id === 'chamber04' ? 0x687d82 : 0x879298,
    level.id === 'chamber01' ? 0.012 : 0.017,
  )
  const clock = { value: 0 }
  const dustPositions: number[] = []
  const shafts: T.Mesh[] = []
  const mists: T.Mesh[] = []
  function shaft(source: T.Vector3, end: T.Vector3, width: number, depth: number, warm: boolean) {
    const axis = source.clone().sub(end)
    const invModel = new T.Matrix4()
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.55, 1, axis.length(), 24, 1, true),
      new T.ShaderMaterial({
        ...additive,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: {
          tint: { value: warm ? new T.Color(1, 0.56, 0.23) : new T.Color(0.65, 0.82, 1) },
          power: { value: warm ? 0.075 : 0.028 },
          invModel: { value: invModel },
          windowShaft: { value: warm },
        },
        vertexShader: `uniform mat4 invModel; varying float height,wallDistance; varying vec2 rim,eye;
          void main(){wallDistance=(modelMatrix*vec4(position,1.)).z;height=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);
            vec3 localCamera=(invModel*vec4(cameraPosition,1.)).xyz;
            rim=position.xz;eye=localCamera.xz-position.xz;
            gl_Position=projectionMatrix*p;}`,
        fragmentShader: `uniform vec3 tint;uniform float power;uniform bool windowShaft;varying float height,wallDistance;varying vec2 rim,eye;
          void main(){float facing=abs(dot(rim/max(length(rim),1e-4),eye/max(length(eye),1e-4)));
            float fade=smoothstep(0.,.78,height)*(1.-smoothstep(.87,1.,height));
            if(windowShaft) fade*=smoothstep(0.,.80,wallDistance);
            gl_FragColor=vec4(tint,power*fade*pow(max(0.,facing),3.5));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    beam.position.lerpVectors(source, end, 0.5)
    beam.quaternion.setFromUnitVectors(up, axis.normalize())
    beam.scale.set(width, 1, depth)
    beam.updateMatrix()
    invModel.copy(beam.matrix).invert()
    group.add(beam)
    shafts.push(beam)
  }
  const window = level.walls.find((w) => w.id === (level.observationWall ?? 'north-east'))
  const bay = window && observationBay(level)
  let steam: T.Group | undefined
  if (desktop && window && bay) {
    steam = new T.Group()
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
      uniforms: { time: clock },
      vertexShader: `attribute float ceilingY; varying vec2 plumeUv; varying vec3 eye, face; varying float ceilGap;
        void main(){
          plumeUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.);
          ceilGap = ceilingY - w.y;
          vec4 p = viewMatrix * w;
          eye = -p.xyz;
          face = normalMatrix * normal;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `uniform float time; varying vec2 plumeUv; varying vec3 eye, face; varying float ceilGap;
        float hash2(vec2 p){
          p=fract(p*vec2(123.34,456.21));
          p+=dot(p,p+45.32);
          return fract(p.x*p.y);
        }
        float vnoise(vec2 p){
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(
            mix(hash2(i),hash2(i+vec2(1,0)),f.x),
            mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),
            f.y);
        }
        float fbm(vec2 p){
          float v=0., a=.52;
          mat2 r=mat2(.8,-.6,.6,.8);
          for(int i=0;i<3;i++){ v+=a*vnoise(p); p=r*p*2.08+vec2(7.3,4.1); a*=.48; }
          return v;
        }
        void main(){
          vec2 flow = vec2(plumeUv.x * 3.4, plumeUv.y * 3.2 - time * .52);
          float curl = fbm(flow * .68);
          float vapor = fbm(flow + vec2(2.1 * curl, -.65 * curl));
          float across = abs(2. * plumeUv.x - 1. + (curl - .5) * .42);
          float envelope = (1. - smoothstep(.32, .95, across))
                         * smoothstep(0., .045, plumeUv.y) * (1. - smoothstep(.28, 1., plumeUv.y))
                         * smoothstep(.02, .34, ceilGap);
          float facing = abs(dot(normalize(eye), normalize(face)));
          gl_FragColor = vec4(.72, .80, .83, .21 * envelope * facing * smoothstep(.14,.70,vapor));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    for (const sign of [-1, 1]) {
      const jamb = bay.x + sign * bay.width / 2
      const outer = window.center[0] + sign * window.size[0] / 2
      const ventX = (outer + jamb) / 2
      const ventWidth = Math.min(.90, Math.abs(outer - jamb) * .55)
      // Find lowest ceiling/overhanging deck directly above this vent so steam never pierces it
      let ceilingY = h
      for (const wall of level.walls) {
        if (wall.rotation) continue
        const [wx, wy, wz] = wall.center, [wsx, wsy, wsz] = wall.size
        const bottomY = wy - wsy / 2
        if (bottomY <= bay.y - 0.08) continue
        if (Math.abs(ventX - wx) <= wsx / 2 + ventWidth * 0.65 && wz - wsz / 2 <= 1.35 && wz + wsz / 2 >= -0.2) {
          ceilingY = Math.min(ceilingY, bottomY)
        }
      }
      const clearance = Math.max(0.16, ceilingY - bay.y - 0.05)
      const maxRise = Math.min(1.5, Math.max(0.10, clearance * 0.78))
      const spreadScale = Math.min(1.0, clearance / 0.85)
      for (let i = 0; i < 3; i++) {
        const geo = new T.PlaneGeometry(1, 1, 1, 12)
        const positions = geo.attributes.position, uv = geo.attributes.uv
        const angle = (i - 1) * Math.PI / 3
        const ceilAttr = new Float32Array(positions.count).fill(ceilingY)
        for (let j = 0; j < positions.count; j++) {
          const t = uv.getY(j), across = (uv.getX(j) - .5) * (1 + t * .85)
          const spread = across * Math.sin(angle) * .28 * spreadScale
          positions.setXYZ(j,
            across * Math.cos(angle) * ventWidth + sign * .12 * t * t,
            Math.min(clearance, maxRise * t * t + spread),
            1.12 * t - 1.4 * t * spread)
        }
        geo.setAttribute('ceilingY', new T.BufferAttribute(ceilAttr, 1))
        geo.computeVertexNormals()
        const sheet = new T.Mesh(geo, material)
        sheet.position.set(ventX, bay.y, .015)
        steam.add(sheet)
      }
    }
    group.add(steam)
  }
  if (bay) {
    const source = new T.Vector3(bay.x, bay.y, 0.03)
    shaft(
      source,
      source.clone().add(new T.Vector3(-0.7, -source.y * 0.78, 4.4)),
      Math.min(3.0, bay.width * .45),
      0.75,
      true,
    )
  }
  // Match the bay layout and exclusions used by the shell bake.
  const nx = Math.ceil((x1 - x0) / 7.5), nz = Math.ceil((z1 - z0) / 6.5)
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = x0 + (i + .5) * (x1-x0) / nx, z = z0 + (j + .5) * (z1-z0) / nz
      if (level.cubes.some(c => c.dropper && Math.abs(c.dropper[0]-x)<1.4 && Math.abs(c.dropper[2]-z)<2.5)) continue
      if (level.panels.some(p => p.wall === 'ceiling' && Math.abs(p.origin[0]-x)<p.halfWidth+.4 &&
          Math.abs(p.origin[2]-z)<p.halfHeight+1.5)) continue
      const source = new T.Vector3(x,h-.18,z)
      const length = Math.min(h*.82,8)
      shaft(source, source.clone().add(new T.Vector3(.14*(-1)**i,-1,-.11*(-1)**j).multiplyScalar(length)),
        .78, 1.48, false)
    }
  }
  for (let i = 0; i < 184; i++) {
    const beam = shafts[i % shafts.length],
      t = Math.random() - 0.5
    const p = new T.Vector3(
      (Math.random() - 0.5) * beam.scale.x * 1.4,
      t * (beam.geometry as T.CylinderGeometry).parameters.height,
      (Math.random() - 0.5) * beam.scale.z * 1.4,
    )
    dustPositions.push(...p.applyQuaternion(beam.quaternion).add(beam.position).toArray())
  }
  const dustGeo = new T.BufferGeometry()
  dustGeo.setAttribute('position', new T.Float32BufferAttribute(dustPositions, 3))
  const dust = new T.Points(
    dustGeo,
    new T.ShaderMaterial({
      ...additive,
      uniforms: { time: clock },
      vertexShader: `uniform float time;varying float strength;
    void main(){vec3 p=position;float phase=p.x*3.+p.z*1.8;
      p+=vec3(sin(time*.21+phase),cos(time*.31+phase),sin(time*.17-phase))*.18;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(8./max(.1,-mv.z),1.,3.);strength=.12+.09*sin(phase+time*.55);}`,
      fragmentShader: `varying float strength;${glow}
    void main(){gl_FragColor=vec4(.9,.91,.8,strength*glow(gl_PointCoord*2.-1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  group.add(dust)
  for (const zone of level.hazards ?? []) {
    if (zone.playerOnly) continue
    const [a, , b] = zone.min,
      [x, y, z] = zone.max
    const mist = new T.Mesh(
      new T.PlaneGeometry(x - a, z - b, 22, 20),
      new T.ShaderMaterial({
        ...additive,
        side: T.DoubleSide,
        uniforms: { time: clock },
        vertexShader: `uniform float time;varying vec2 v;
        void main(){v=uv;vec3 p=position;p.z+=.08*sin(p.x*1.4+p.y+time*.31);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `uniform float time;varying vec2 v;
        void main(){vec2 rim=min(v,1.-v);float fade=smoothstep(0.,.08,min(rim.x,rim.y));
          float wave=sin(v.x*21.+sin(v.y*11.+time*.24)*2.+time*.27);
          float drift=.5+.5*sin(v.y*31.+wave*3.-time*.41);
          gl_FragColor=vec4(.23,.49,.51,fade*drift*drift*(.045+.035*wave));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    )
    mist.rotation.x = -Math.PI / 2
    mist.position.set((x + a) / 2, y + 0.2, (z + b) / 2)
    group.add(mist)
    mists.push(mist)
  }

  // Layer two is eye-only. Skip dust, steam and shafts in auxiliary views.
  group.traverse(node => node.layers.set(2))
  const splashes = (level.hazards ?? []).filter(zone => !zone.playerOnly).map(() => {
    const material = new T.ShaderMaterial({
      ...additive, uniforms: { age: { value: 2 } },
      vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float age;void main(){
        float radius=length(p), wave=radius-age*.64;
        float rings=exp(-80.*abs(wave))+exp(-100.*abs(wave+.10))*.68+exp(-120.*abs(wave+.19))*.38;
        gl_FragColor=vec4(.28,1.45,1.17,rings*(1.-smoothstep(.2,1.5,age)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    const ring = new T.Mesh(new T.PlaneGeometry(4,4),material)
    ring.rotation.x=-Math.PI/2
    ring.visible=false
    group.add(ring)
    // Keep the old shell at the waterline while physics releases the replacement.
    const shell = cubeModel.clone(), age = material.uniforms.age
    const dissolve = new T.ShaderMaterial({
      uniforms: { age },
      vertexShader: `varying vec3 p,n;void main(){
        p=position;n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec3 p,n;uniform float age;void main(){
        float veins=sin(p.x*43.+sin(p.z*21.))*sin(p.y*31.-p.z*8.);
        float coverage=.52+p.y+.16*veins-age*2.6;
        if(coverage<0.)discard;
        float rim=1.-smoothstep(.015,.15,coverage);
        gl_FragColor=vec4(vec3(.22,.32,.30)*(.65+.35*dot(normalize(n),vec3(.2,.9,.38)))+
                          vec3(.12,1.6,.98)*rim,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    shell.traverse(node => {
      if (node instanceof T.Mesh) {
        node.material=dissolve
        node.castShadow=false
      }
    })
    shell.visible=false
    group.add(shell)
    return { ring, shell, y:0 }
  })
  let rippleIndex = 0
  const spray = new T.Color(.26,1.65,1.24), steamInk = new T.Color(.12,.19,.17)
  // One ring buffer for all gameplay impulses. Age, drag and expansion run on the GPU.
  const count = 256,
    pool = new T.BufferGeometry()
  function attribute(name: string, size: number) {
    const attr = new T.Float32BufferAttribute(new Float32Array(count * size), size)
    pool.setAttribute(name, attr.setUsage(T.DynamicDrawUsage))
    return attr
  }
  const positions = attribute('position', 3),
    velocities = attribute('velocity', 3)
  const colors = attribute('tint', 3),
    life = attribute('life', 4)
  const particles = new T.Points(
    pool,
    new T.ShaderMaterial({
      ...additive,
      uniforms: { time: clock },
      vertexShader: `attribute vec3 velocity,tint;attribute vec4 life;uniform float time;
      varying vec3 ink;varying float alpha;
      void main(){float age=max(0.,time-life.x);
        if(age>=life.y){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;alpha=0.;ink=vec3(0.);return;}
        float t=age/max(life.y,1e-4);
        vec3 p=position+velocity*age/max(1.+.6*age,1e-4);p.y+=life.w*age*age;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(life.z*(life.w>0.?1.+3.*t:1.)/max(.1,-mv.z),1.,56.);
        alpha=1.-smoothstep(.08,1.,t);ink=tint;}`,
      fragmentShader: `varying vec3 ink;varying float alpha;${glow}
      void main(){gl_FragColor=vec4(ink,alpha*glow(gl_PointCoord*2.-1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  particles.frustumCulled = false
  group.add(particles)
  let cursor = 0,
    emberTime = 0
  const p = new T.Vector3(),
    v = new T.Vector3(),
    n = new T.Vector3()
  function emit(
    origin: T.Vector3,
    velocity: T.Vector3,
    color: T.Color,
    duration: number,
    size: number,
    gravity: number,
  ) {
    const slot = cursor
    positions.setXYZ(slot, origin.x, origin.y, origin.z)
    velocities.setXYZ(slot, velocity.x, velocity.y, velocity.z)
    colors.setXYZ(slot, color.r, color.g, color.b)
    life.setXYZW(slot, clock.value, duration, size, gravity)
    positions.addUpdateRange(slot * 3, 3)
    velocities.addUpdateRange(slot * 3, 3)
    colors.addUpdateRange(slot * 3, 3)
    life.addUpdateRange(slot * 4, 4)
    cursor = (slot + 1) % count
    positions.needsUpdate = velocities.needsUpdate = colors.needsUpdate = life.needsUpdate = true
  }
  const ember = new T.Color(3.4, 0.63, 0.12),
    vapor = new T.Color(0.16, 0.22, 0.25)
  return {
    detail(enabled: boolean) {
      for (const shaft of shafts) shaft.visible = enabled
      for (const mist of mists) mist.visible = enabled
      dust.visible = enabled
      if (steam) steam.visible = enabled
    },
    show(play: boolean) {
      group.visible = play
      scene.fog = play ? fog : null
    },
    update(dt: number, sim: ChamberPhysics) {
      clock.value += dt
      for (const { ring, shell, y } of splashes) {
        ring.material.uniforms.age.value += dt
        const age = ring.material.uniforms.age.value
        ring.visible = age < 1.5
        shell.visible = age < .45
        shell.position.y = y-age*.94
      }
      emberTime += dt
      while (emberTime >= 0.05) {
        emberTime -= 0.05
        for (const seg of sim.laserSegments)
          if (seg.sparks) {
            n.subVectors(seg.start, seg.end).normalize()
            p.copy(seg.sparks).addScaledVector(n, 0.045)
            v.randomDirection().multiplyScalar(0.75).addScaledVector(n, 1.3)
            v.y += 0.65
            emit(p, v, ember, 0.24 + Math.random() * 0.27, 26, -3.8)
          }
      }
    },
    portal(g: Gate, key: ColorKey) {
      const ink = new T.Color(key === 'blue' ? 0x38baff : 0xff782d).multiplyScalar(2.9)
      const right = new T.Vector3(...g.panel.right),
        vertical = new T.Vector3(...g.panel.up)
      n.fromArray(g.panel.normal)
      for (let i = 0; i < 56; i++) {
        const a = ((i + Math.random()) * Math.PI * 2) / 56
        p.copy(g.center)
          .addScaledVector(right, RX * Math.cos(a))
          .addScaledVector(vertical, RY * Math.sin(a))
          .addScaledVector(n, 0.06)
        v.randomDirection()
          .multiplyScalar(0.9)
          .addScaledVector(n, 1 + Math.random() * 2)
        emit(p, v, ink, 0.22 + Math.random() * 0.32, 20, -2)
      }
    },
    splash(impact: CoolantImpact) {
      const splash = splashes[rippleIndex++ % splashes.length]
      const { ring, shell } = splash
      shell.position.copy(impact.center)
      shell.quaternion.copy(impact.rotation)
      shell.scale.setScalar(impact.size/.85)
      splash.y = impact.center.y
      const at = ring.position.copy(impact.center)
      at.y = impact.surfaceY+.016
      ring.material.uniforms.age.value = 0
      for (let i=0; i<80; i++) {
        const a = i*2.39996, radius=Math.random()*.39
        p.copy(at); p.x += Math.cos(a)*radius; p.z += Math.sin(a)*radius
        v.set(Math.cos(a)*2.1,1.4+Math.random()*3.5,Math.sin(a)*2.1)
        emit(p,v,spray,.38+Math.random()*.32,18+Math.random()*18,-5.2)
        if (i%8 === 0) {
          p.y += Math.random()*.53
          v.multiplyScalar(.23)
          emit(p,v,steamInk,.9+Math.random()*.3,86,.35)
        }
      }
    },
    launch(at: T.Vector3) {
      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI * 2) / 48
        v.set(Math.cos(a), 0.18 + Math.random() * 0.3, Math.sin(a))
        p.copy(at).addScaledVector(v, 0.48)
        p.y += 0.15
        emit(p, v.multiplyScalar(1.5 + Math.random()), vapor, 0.52, 95, 0.16)
      }
    },
    reset() {
      for (const { ring, shell } of splashes) {
        ring.material.uniforms.age.value = 2
        ring.visible = shell.visible = false
      }
      life.array.fill(0)
      life.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      group.traverse((obj) => {
        if (obj instanceof T.Points || obj instanceof T.Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
    },
  }
}
