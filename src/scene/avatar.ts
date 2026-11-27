import * as T from 'three'

/** A small rig with the same pivot layout for scenes created without an asset loader. */
function fallbackAvatar() {
  const model = new T.Group()
  const suit = new T.MeshStandardMaterial({ color: 0xe5e5df, roughness: .52 })
  const orange = new T.MeshStandardMaterial({ color: 0xd86125 })
  const rubber = new T.MeshStandardMaterial({ color: 0x29313a })
  const geometry = new T.SphereGeometry(.5, 10, 8)
  function joint(parent: T.Object3D, name: string, x: number, y: number, z = 0) {
    const node = new T.Group()
    node.name = name
    node.position.set(x,y,z)
    parent.add(node)
    return node
  }
  function shell(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number) {
    const mesh = new T.Mesh(geometry, mat)
    mesh.position.set(x,y,z)
    mesh.scale.set(width,height,depth)
    parent.add(mesh)
    return mesh
  }
  const pelvis = joint(model,'Pelvis',0,.87)
  shell(pelvis,orange,0,0,0,.34,.19,.25)
  const torso = joint(pelvis,'Torso',0,.09)
  shell(torso,suit,0,.21,0,.38,.50,.25)
  const head = joint(torso,'Head',0,.471)
  shell(head,suit,0,.15,0,.25,.29,.26)
  shell(head,rubber,0,.15,-.069,.255,.12,.19)
  for (const [side,tag] of [[-1,'L'],[1,'R']] as const) {
    const hip = joint(pelvis,'Hip'+tag,side*.097,-.01)
    shell(hip,orange,0,-.19,0,.18,.44,.20)
    const knee = joint(hip,'Knee'+tag,0,-.401,-.011)
    shell(knee,suit,0,-.17,.01,.14,.39,.15)
    const ankle = joint(knee,'Ankle'+tag,0,-.372,.011)
    shell(ankle,rubber,0,-.041,-.047,.15,.091,.27)
    const arm = joint(torso,'Arm'+tag,side*.19,.399)
    shell(arm,suit,side*.02,-.12,0,.13,.29,.15)
    const elbow = joint(arm,'Elbow'+tag,side*.04,-.256,-.03)
    shell(elbow,rubber,-side*.075,.035,-.13,.11,.12,.34).rotation.y = side*.5
  }
  const gun = joint(torso,'Gun',.055,.228,-.19)
  shell(gun,suit,0,0,-.10,.17,.15,.29)
  shell(gun,rubber,0,0,-.23,.10,.10,.22)
  const core = shell(gun,new T.MeshStandardMaterial({ emissive: 0x22b8ff }),0,0,-.34,.061,.061,.02)
  core.name = 'GunCore'
  return model
}

export function makeAvatar(scene: T.Scene, model?: T.Group) {
  const body = model?.clone(true) ?? fallbackAvatar()
  body.name = 'Test subject'
  scene.add(body)
  const joint = (name: string) => body.getObjectByName(name)!
  const pelvis = joint('Pelvis'), torso = joint('Torso'), head = joint('Head')
  const legs = (['L','R'] as const).map((tag,i) => ({
    sign: i*2-1, hip: joint('Hip'+tag), knee: joint('Knee'+tag), ankle: joint('Ankle'+tag),
    arm: joint('Arm'+tag), elbow: joint('Elbow'+tag),
  }))
  // Pivot the entire two-handed grip at shoulder height to preserve wrist contact.
  const aim = new T.Group()
  aim.position.y = legs[0].arm.position.y
  torso.add(aim)
  for (const node of [legs[0].arm,legs[1].arm,joint('Gun')]) aim.attach(node)
  const core = joint('GunCore') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const coreMaterial = core.material.clone()
  core.material = coreMaterial
  const blue = new T.Color(0x22b8ff), red = new T.Color(0xff5a1f)
  body.traverse(node => node.layers.set(1))

  const hipHeight = pelvis.position.y
  const { knee, ankle } = legs[0]
  const upper = knee.position.length(), lower = ankle.position.length()
  const thighRest = Math.atan2(-knee.position.z,-knee.position.y)
  const shinRest = Math.atan2(-ankle.position.z,-ankle.position.y)
  const legHeight = -(knee.position.y+ankle.position.y)
  const clamp = T.MathUtils.clamp
  let look = 0, carry = 0, air = 0, gait = 0
  return (eye: T.Vector3, yaw: number, eyeHeight: number, stride: number, speed: number,
    grounded: boolean, pitch = 0, held = false, lastColor: 'blue' | 'red' = 'blue', dt = 1/60) => {
    const blend = 1-Math.exp(-14*Math.max(0,dt))
    look += (clamp(pitch,-1.2,1.2)-look)*blend
    carry += (Number(held)-carry)*blend
    air += (Number(!grounded)-air)*blend
    gait += (clamp(speed,0,1)*(1-air)-gait)*blend
    coreMaterial.emissive.lerp(lastColor === 'blue' ? blue : red, blend)
    coreMaterial.color.copy(coreMaterial.emissive)
    body.position.copy(eye)
    body.position.y -= eyeHeight
    body.position.x += .14*Math.sin(yaw)
    body.position.z += .14*Math.cos(yaw)
    body.rotation.y = yaw

    const crouch = clamp(1.7-eyeHeight,0,.55)
    const wave = Math.sin(stride)
    const drop = crouch + gait*(.04+.015*Math.cos(2*stride))
    pelvis.position.y = hipHeight-drop
    pelvis.position.z = crouch*.18
    torso.rotation.set(look*.18-crouch*.43-air*.13, wave*gait*.12, Math.cos(stride)*gait*.022)
    head.rotation.x = look*.86-torso.rotation.x
    aim.rotation.x = look*.90-torso.rotation.x
    for (const {sign,hip,knee,ankle,arm,elbow} of legs) {
      // Solve a two-link leg to a foot moving along the ground on the support
      // half of the cycle and clearing it on the return. Flexion stays forward.
      const swing = wave*sign
      const lift = gait*.135*Math.max(0,Math.cos(stride)*sign)
      const reach = swing*gait*.21 + pelvis.position.z
      const down = legHeight-drop-lift
      const distance = clamp(Math.hypot(reach,down),Math.abs(upper-lower)+1e-5,upper+lower)
      const hipFlex = Math.atan2(reach,down) + Math.acos(clamp(
        (distance**2+upper**2-lower**2)/(2*distance*upper),-1,1))
      const kneeFlex = Math.acos(clamp((distance**2-upper**2-lower**2)/(2*upper*lower),-1,1))
      hip.rotation.x = T.MathUtils.lerp(hipFlex-thighRest, .57+sign*.17,air)
      knee.rotation.x = T.MathUtils.lerp(-kneeFlex+thighRest-shinRest,-1.04-sign*.15,air)
      ankle.rotation.x = -hip.rotation.x-knee.rotation.x + lift*.9-air*.20
      arm.rotation.set(-swing*gait*.066*(1-carry),0,sign*carry*.16)
      elbow.rotation.set(carry*.08,sign*carry*.10,0)
    }
  }
}
