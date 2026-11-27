import * as T from 'three'
import { portalColors } from '../portal/display'
import type { ColorKey } from '../portal/math'

const up = new T.Vector3(0,1,0), front = new T.Vector3(0,0,1)
function glow() {
  return new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })
}

function shot(scene: T.Scene) {
  const group = new T.Group(), bolt = new T.Group(), burst = new T.Group()
  group.visible = false
  scene.add(group)
  const white = glow(), plasma = glow(), impact = glow()
  white.color.setRGB(3,2.8,2.7)
  plasma.opacity = .35
  bolt.add(new T.Mesh(new T.SphereGeometry(.056,12,8),white),
    new T.Mesh(new T.SphereGeometry(.115,12,8),plasma))
  // Three tapered filaments share the curved centerline and one draw call.
  const segments = 36, sides = 5
  const positions: number[] = [], indices: number[] = []
  for (let strand=0;strand<3;strand++) {
    for (let i=0;i<=segments;i++) for (let j=0;j<sides;j++) {
      positions.push(i/segments,j/sides*Math.PI*2,strand)
      if (i===segments) continue
      const k=(strand*(segments+1)+i)*sides, a=k+j,b=k+(j+1)%sides
      indices.push(a,b,a+sides,b,b+sides,a+sides)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setIndex(indices)
  const filament = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
    uniforms: { span:{value:0}, phase:{value:0}, fade:{value:1}, tint:{value:new T.Color()} },
    vertexShader: `uniform float span,phase;varying float along,core;
      void main(){along=position.x;core=1.-step(.5,position.z);
        float envelope=sin(3.14159*along);
        float angle=along*19.-phase+3.14159*position.z;
        vec2 crossSection=vec2(cos(position.y),sin(position.y))*mix(.009,.018,core)*(.3+.7*along);
        crossSection+=(1.-core)*vec2(cos(angle),sin(angle))*envelope*.10;
        crossSection+=vec2(.13,-.12)*envelope*min(span,2.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(crossSection.x,along*span,crossSection.y,1.);
      }`,
    fragmentShader:`uniform vec3 tint;uniform float fade;varying float along,core;
      void main(){gl_FragColor=vec4(tint*2.5+core*.55,fade*(.12+.87*along));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const trail=new T.Mesh(geo,filament)
  trail.frustumCulled=false
  const ring=new T.Mesh(new T.TorusGeometry(.35,.014,6,48),impact)
  const swirl=new T.Mesh(new T.TorusGeometry(.27,.022,6,36,Math.PI*1.55),impact)
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(.022),impact,24)
  sparks.frustumCulled=false
  burst.add(ring,swirl,sparks)
  group.add(trail,bolt,burst)
  const start=new T.Vector3(), end=new T.Vector3(), delta=new T.Vector3()
  const mote=new T.Object3D(), velocities=Array.from({length:24},()=>new T.Vector3())
  let age=0, flight=0, decay=0, accepted=false
  return {
    group,
    fire(from:T.Vector3, to:T.Vector3, normal:T.Vector3, key:ColorKey, accept:boolean) {
      group.visible=true
      start.copy(from); end.copy(to)
      accepted=accept
      age=0
      const distance=start.distanceTo(end)
      flight=distance ? T.MathUtils.clamp(distance/54,.09,.27) : 0
      decay=accepted ? .43 : .28
      burst.position.copy(end).addScaledVector(normal,.046)
      burst.quaternion.setFromUnitVectors(front,normal)
      filament.uniforms.tint.value.set(portalColors[key])
      plasma.color.copy(filament.uniforms.tint.value).multiplyScalar(3)
      if (accepted) impact.color.copy(plasma.color)
      else impact.color.setRGB(3.2, 2.2, 1.35)
      sparks.count=accepted ? 24 : 20
      velocities.forEach((v,i)=>{
        const a=2*Math.PI*(i+Math.random()*.7)/sparks.count
        const spread = accepted ? 1 : 1.55
        v.set(Math.cos(a)*spread,Math.sin(a)*spread,.24+Math.random()*(accepted ? 1 : 1.4)).multiplyScalar(.45+Math.random())
      })
      this.update(0,from)
      return flight
    },
    update(dt:number,muzzle?:T.Vector3) {
      if (!group.visible) return
      age+=dt
      if (age>=flight+decay) { group.visible=false; return }
      const head=flight ? Math.min(1,age/flight) : 1
      bolt.visible=head<1
      bolt.position.lerpVectors(start,end,head)
      const elapsed=Math.max(0,age-flight), t=elapsed/decay
      trail.visible=flight>0 && elapsed<.10
      if (trail.visible) {
        trail.position.lerpVectors(muzzle ?? start,end,Math.max(0,head-.58)+elapsed/.10*.58)
        delta.subVectors(bolt.position,trail.position)
        filament.uniforms.span.value=delta.length()
        trail.quaternion.setFromUnitVectors(up,delta.normalize())
        filament.uniforms.phase.value=age*34
        filament.uniforms.fade.value=1-elapsed/.10
      }
      burst.visible=head===1
      if (!burst.visible) return
      ring.scale.set(.16+t*(accepted?2.85:.55),.16+t*(accepted?3.9:.55),1)
      swirl.visible=accepted
      swirl.rotation.z=4.6*t
      swirl.scale.setScalar(.16+2.95*t)
      impact.opacity=(1-t)**(accepted ? 1.5 : 2.0)
      for(let i=0;i<sparks.count;i++){
        const v=velocities[i]
        mote.position.copy(v).multiplyScalar(t)
        mote.position.y-=.35*t*t
        mote.scale.set(.55,2.7*(1-t)+.4,.55)
        mote.quaternion.setFromUnitVectors(up,delta.copy(v).normalize())
        mote.updateMatrix()
        sparks.setMatrixAt(i,mote.matrix)
      }
      sparks.instanceMatrix.needsUpdate=true
    },
  }
}
export class Shots {
  private pool
  private next=0
  constructor(scene:T.Scene) { this.pool=Array.from({length:5},()=>shot(scene)) }
  fire(...args:Parameters<ReturnType<typeof shot>['fire']>) {
    const flight = this.pool[this.next].fire(...args)
    this.next=(this.next+1)%this.pool.length
    return flight
  }
  update(dt:number,muzzle?:T.Vector3) { for(const effect of this.pool) effect.update(dt,muzzle) }
  get visible() { return this.pool.some(effect=>effect.group.visible) }
}
