import * as T from 'three'
export const metal = (c: T.ColorRepresentation, roughness = 0.55, metalness = 0.35) =>
  new T.MeshStandardMaterial({
    color: c,
    roughness,
    metalness,
    ...(metalness >= 0.35 && details.steel
      ? { ...details.steel, roughness: Math.min(1.5, roughness / 0.4) }
      : {}),
  })
export const emit = (c: T.ColorRepresentation) => new T.MeshBasicMaterial({ color: c })
export function box(parent: T.Object3D, size: number[], xyz: number[], mat: T.Material | T.Material[]) {
  const mesh = new T.Mesh(new T.BoxGeometry(size[0], size[1], size[2]), mat)
  mesh.position.fromArray(xyz)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
export function texture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
type Finish = 'white' | 'dark' | 'floor' | 'steel'

type Surface = { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture }
const details: Partial<Record<Finish, Surface>> = {}
const shared = new WeakSet<T.Texture>()
export const sharedSurface = (texture: T.Texture) => shared.has(texture)
let loading: Promise<void[]> | undefined

export function loadSurfaces(base: string, load: (stem: string) => Promise<T.Texture>) {
  if (typeof Image === 'undefined') return
  loading ??= Promise.all(
    (['dark', 'white', 'floor', 'steel'] as const).map(async (kind) => {
      async function channel(name: string) {
        const t = await load(base + 'materials/' + kind + '-' + name)
        t.colorSpace = name === 'albedo' ? T.SRGBColorSpace : T.NoColorSpace
        t.flipY = false
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.minFilter = T.LinearMipmapLinearFilter
        t.generateMipmaps = !(t instanceof T.CompressedTexture)
        t.anisotropy = 8
        shared.add(t)
        return t
      }
      const [map, normalMap, roughnessMap] = await Promise.all(['albedo', 'normal', 'roughness'].map(channel))
      details[kind] = { map, normalMap, roughnessMap }
    }),
  )
  return loading
}
// Scale the authored roughness maps so machined edges catch narrower reflections.
export function finishPuzzleProp(root: T.Group) {
  root.traverse((node) => {
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
    const mat = node.material
    if (mat.name === 'Titanium') {
      mat.roughness = .70
      mat.envMapIntensity = 1.22
    } else if (mat.name === 'Vermilion' || mat.name === 'Ceramic') {
      mat.roughness = .86
    } else if (mat.name === 'Plasma') {
      mat.emissiveIntensity = 2.7
    }
  })
}
let hazardStripeMap: T.CanvasTexture | null = null
function getHazardStripeMap() {
  if (hazardStripeMap) return hazardStripeMap
  hazardStripeMap = texture((c, w, h) => {
    // Weathered industrial Foldline safety caution tape: deep amber-ochre & dark charcoal chevrons
    // framed by dark steel border lines with subtle painted scuffs.
    c.fillStyle = '#1e2224'
    c.fillRect(0, 0, w, h)
    c.save()
    c.fillStyle = '#c89226'
    // Exact divisor of 256 so stripes tile seamlessly along u with zero seam.
    const period = 64
    for (let x = -h; x < w + h; x += period) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + period * 0.5, 0)
      c.lineTo(x + period * 0.5 - h, h)
      c.lineTo(x - h, h)
      c.closePath()
      c.fill()
    }
    c.restore()
    // Dark painted border rails along both outer edges
    c.fillStyle = '#171b1d'
    c.fillRect(0, 0, w, 18)
    c.fillRect(0, h - 18, w, 18)
    // Subtle industrial wear/scuffing so it sits grounded into the concrete deck
    for (let i = 0; i < 160; i++) {
      const sx = ((i * 73.13) % 1) * w
      const sy = ((i * 41.77) % 1) * h
      c.fillStyle = i % 2 ? 'rgba(26,30,31,0.22)' : 'rgba(225,212,182,0.12)'
      c.fillRect(sx, sy, 2 + (i % 7), 1 + (i % 3))
    }
  }, 256, 256)
  hazardStripeMap.wrapS = hazardStripeMap.wrapT = T.RepeatWrapping
  return hazardStripeMap
}

export function finishShell(material: T.MeshStandardMaterial) {
  if (material.name === 'Safety ochre') {
    material.color.setHex(0xffffff)
    material.map = getHazardStripeMap()
    material.roughness = 0.62
    material.metalness = 0.12
    shared.add(material.map)
    return
  }
  const kind = material.name.startsWith('Basalt')
    ? 'dark'
    : material.name.startsWith('Terrazzo')
      ? 'floor'
      : material.name.startsWith('Porcelain enamel')
        ? 'white'
        : material.name === 'Edge band'
          ? 'steel'
          : null
  if (kind && details[kind]) {
    // Shell UV0 covers one panel face. Irradiance has its own atlas on channel 1.
    Object.assign(material, details[kind])
    const strength = { dark: 0.84, white: 0.56, floor: 0.26, steel: 0.76 }[kind]
    if (kind === 'floor' && material instanceof T.MeshPhysicalMaterial) {
      material.clearcoatRoughnessMap = details.floor!.roughnessMap
      material.clearcoatRoughness = 0.85
    }
    material.normalScale.set(strength, Math.sign(material.normalScale.y) * strength)
    material.roughness = { dark: 1.03, white: 1, floor: 1, steel: 1 }[kind]
  }
}
export function print(
  parent: T.Object3D,
  label: string,
  xyz: number[],
  width: number,
  height: number,
  yaw: number,
  color: string,
  background?: string,
) {
  const map = texture(
    (c, w, h) => {
      if (background) {
        c.fillStyle = background
        c.fillRect(0, 0, w, h)
      }
      c.fillStyle = color
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.font = 'bold ' + h * 0.81 + 'px "Barlow Condensed", sans-serif'
      c.fillText(label, w / 2, h * 0.49, w * 0.95)
    },
    Math.round((192 * width) / height),
    192,
  )
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  mesh.position.fromArray(xyz)
  mesh.rotation.y = yaw
  parent.add(mesh)
  return mesh
}

// Store the first moment in world space. Normalization against the unperturbed
// shading normal retains the RGB bake when the normal map is flat.
export function applyBakedDirection(mat: T.MeshStandardMaterial, atlas: {value: T.Texture | null},
  enabled: { value: boolean }, room: { min: number[], max: number[] }) {
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      directionAtlas: atlas, useDirection: enabled,
      roomMin: {value: new T.Vector3(...room.min)}, roomMax: {value: new T.Vector3(...room.max)},
    })
    shader.vertexShader = 'varying vec3 probeWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n probeWorld = (modelMatrix * vec4(transformed,1.)).xyz;')
    if (mat.name.startsWith('Terrazzo')) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 roomCenter = .5 * (roomMin + roomMax);
        float travelLane = min(abs(probeWorld.z - roomCenter.z),
          min(abs(probeWorld.x - mix(roomMin.x, roomMax.x, .21)),
              abs(probeWorld.x - mix(roomMin.x, roomMax.x, .87))));
        roughnessFactor *= mix(.89,1.,smoothstep(.28,1.4,travelLane));`)
    }
    shader.fragmentShader = `uniform sampler2D directionAtlas;
      uniform bool useDirection; uniform vec3 roomMin,roomMax; varying vec3 probeWorld;
      ` + shader.fragmentShader.replace('#include <normal_fragment_maps>',
      'vec3 baseNormal = normal;\n#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps.replace(
        'irradiance += lightMapIrradiance;', `
        if(useDirection){
          vec3 moment = texture2D(directionAtlas, vLightMapUv).rgb * 2. - 1.;
          vec3 incoming = mat3(viewMatrix) * moment / max(length(moment),.001);
          float base = max(0.,dot(baseNormal,incoming)), perturbed = max(0.,dot(normal,incoming));
          lightMapIrradiance *= mix(1.,clamp((.24+perturbed)/(.24+base),.5,1.65),min(1.,length(moment)));
        }
        irradiance += lightMapIrradiance;`))
      .replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `
        vec3 safeRay = mix(vec3(-1.),vec3(1.),step(vec3(0.),reflectVec))*max(abs(reflectVec),vec3(.0001));
        vec3 farHit = max((roomMin-probeWorld)/safeRay,(roomMax-probeWorld)/safeRay);
        float travel = max(0.,min(farHit.x,min(farHit.y,farHit.z)));
        vec3 offset = probeWorld + travel*reflectVec - .5*(roomMin+roomMax);
        reflectVec = offset/max(length(offset),.001);
        vec4 envMapColor = textureCubeUV(envMap,envMapRotation*reflectVec,roughness);
        envMapColor.rgb *= .12+.88*smoothstep(.003,.20,dot(texture2D(lightMap,vLightMapUv).rgb,vec3(.2126,.7152,.0722)));`))
  }
}
