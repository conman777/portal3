import * as T from 'three'
import type { Chamber } from '../levels/schema'
import { buildSpaceObservatory } from './space-dome'

export interface BiomeHandle {
  setPlayMode(playing: boolean): void
  update(timeSeconds: number): void
  dispose(): void
}

interface GlassStyle {
  tintHex: number
  glassRgb: [number, number, number]
  fresnelRgb: [number, number, number]
  mullionRgb: [number, number, number]
  bevelRgb: [number, number, number]
  mullionPitch: number
  baseAlpha: number
  northClearX?: number
  humidityBand?: number
}

function seededRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Paint a crisp 512x512 alpha-cutout leafy branch spray (individual leaves, veins, twig). */
function makeLeafClusterTexture(
  palette: string[],
  blossomColors?: string[],
  seed = 11,
): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 512, 512)

  // Subtle branching woody twigs from bottom-center
  c.strokeStyle = '#473628'
  c.lineCap = 'round'
  for (let b = 0; b < 5; b++) {
    const ang = -Math.PI / 2 + (b - 2) * 0.42 + (rng() - 0.5) * 0.14
    const len = 175 + rng() * 140
    c.lineWidth = 4 + rng() * 3
    c.beginPath()
    c.moveTo(256, 470)
    const cx = 256 + Math.cos(ang) * len * 0.55 + (rng() - 0.5) * 40
    const cy = 470 + Math.sin(ang) * len * 0.55
    const ex = 256 + Math.cos(ang) * len
    const ey = 470 + Math.sin(ang) * len
    c.quadraticCurveTo(cx, cy, ex, ey)
    c.stroke()
  }

  // Dense organic spray of 140 individual pointed leaves with sunlit highlights
  for (let i = 0; i < 145; i++) {
    const r = Math.pow(rng(), 0.62) * 195
    const a = rng() * Math.PI * 2
    const lx = 256 + Math.cos(a) * r * 1.04
    const ly = 248 + Math.sin(a) * r * 0.96
    const rot = Math.atan2(ly - 300, lx - 256) + (rng() - 0.5) * 1.3
    const len = 24 + rng() * 34
    const wid = len * (0.34 + rng() * 0.2)

    c.save()
    c.translate(lx, ly)
    c.rotate(rot)
    c.fillStyle = palette[Math.floor(rng() * palette.length)]
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(len * 0.45, -wid, len, 0)
    c.quadraticCurveTo(len * 0.45, wid, 0, 0)
    c.fill()
    // Subtle sunlit midrib vein
    c.strokeStyle = 'rgba(235, 250, 200, 0.22)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(2, 0)
    c.lineTo(len * 0.85, 0)
    c.stroke()
    c.restore()
  }

  // Optional delicate botanical blossoms scattered through the foliage
  if (blossomColors && blossomColors.length) {
    for (let i = 0; i < 26; i++) {
      const r = Math.pow(rng(), 0.7) * 165
      const a = rng() * Math.PI * 2
      const bx = 256 + Math.cos(a) * r
      const by = 245 + Math.sin(a) * r
      const col = blossomColors[Math.floor(rng() * blossomColors.length)]
      c.save()
      c.translate(bx, by)
      for (let p = 0; p < 5; p++) {
        c.rotate((Math.PI * 2) / 5)
        c.fillStyle = col
        c.beginPath()
        c.ellipse(7, 0, 7.5, 4.5, 0, 0, Math.PI * 2)
        c.fill()
      }
      c.fillStyle = '#f6d870'
      c.beginPath()
      c.arc(0, 0, 3.2, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a crisp 512x512 alpha-cutout tropical pinnate palm/fern frond with arched leaflets. */
function makePalmFrondTexture(baseHex: string, tipHex: string, seed = 77): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 512, 512)

  // Central rachis stem running vertically from bottom to top
  const stemGrad = c.createLinearGradient(256, 500, 256, 20)
  stemGrad.addColorStop(0, '#2a4a24')
  stemGrad.addColorStop(1, '#5d8a3c')
  c.strokeStyle = stemGrad
  c.lineWidth = 7
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(256, 502)
  c.quadraticCurveTo(260, 260, 256, 22)
  c.stroke()

  // 22 pairs of long tapering leaflets sweeping outward
  const pairs = 22
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1) // 0 = base, 1 = tip
    const y = 472 - t * 432
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI)
    const leafLen = 45 + env * 188
    const leafW = 9 + env * 12
    for (const side of [-1, 1]) {
      c.save()
      c.translate(256, y)
      const angle = side * (1.18 - t * 0.52) + (rng() - 0.5) * 0.08
      c.rotate(angle - Math.PI / 2)
      const g = c.createLinearGradient(0, 0, leafLen, 0)
      g.addColorStop(0, baseHex)
      g.addColorStop(1, tipHex)
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, -leafW * 0.35)
      c.quadraticCurveTo(leafLen * 0.45, -leafW, leafLen, 0)
      c.quadraticCurveTo(leafLen * 0.48, leafW * 0.45, 0, leafW * 0.35)
      c.closePath()
      c.fill()
      c.restore()
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a crisp 256x512 alpha-cutout hanging rainforest vine strand with lush trailing leaves. */
function makeVineTexture(seed = 99): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 256, 512)

  // Two intertwined slender stems
  for (let s = 0; s < 2; s++) {
    c.strokeStyle = s === 0 ? '#244522' : '#31592b'
    c.lineWidth = s === 0 ? 5 : 3.5
    c.beginPath()
    for (let y = 0; y <= 512; y += 16) {
      const x = 128 + Math.sin(y * 0.022 + s * 2.1) * (14 + s * 8)
      if (y === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }

  const greens = ['#1f4d25', '#2a622e', '#387836', '#4a8e3d', '#183d1e']
  for (let i = 0; i < 42; i++) {
    const y = 16 + (i / 41) * 476
    const side = i % 2 === 0 ? -1 : 1
    const x = 128 + Math.sin(y * 0.022) * 14 + side * (6 + rng() * 14)
    const len = 28 + rng() * 32
    const wid = len * 0.52
    c.save()
    c.translate(x, y)
    c.rotate(side * (0.45 + rng() * 0.55) + Math.PI * 0.5)
    c.fillStyle = greens[Math.floor(rng() * greens.length)]
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(len * 0.45, -wid, len, 0)
    c.quadraticCurveTo(len * 0.45, wid, 0, 0)
    c.fill()
    c.strokeStyle = 'rgba(200, 240, 170, 0.22)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(2, 0)
    c.lineTo(len * 0.8, 0)
    c.stroke()
    c.restore()
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Build a curved 3D palm frond plane so tropical fronds arch naturally instead of looking flat. */
function makeCurvedFrondGeometry(width: number, length: number, droop: number): T.PlaneGeometry {
  const geo = new T.PlaneGeometry(width, length, 2, 7)
  geo.translate(0, length * 0.5, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const t = y / length
    pos.setZ(i, pos.getZ(i) + droop * t * t)
  }
  geo.computeVertexNormals()
  return geo
}

/**
 * Converts a chamber's outer Basalt / Shadow-joint perimeter walls into crystal-clear
 * architectural dome glass with structural mullions while keeping floors, piers, ceiling,
 * observation room, and white Porcelain portalable panels 100% solid and readable.
 */
function createPerimeterGlass(level: Chamber, shellRoot: T.Object3D, style: GlassStyle) {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const northCut = style.northClearX ?? (x0 + (x1 - x0) * 0.55)
  const humidity = style.humidityBand ?? 0

  const outerBounds = {
    uRoomMin: { value: new T.Vector3(x0, y0, z0) },
    uRoomMax: { value: new T.Vector3(x1, y1, z1) },
  }

  const glassMat = new T.MeshPhysicalMaterial({
    color: style.tintHex,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    reflectivity: 0.94,
    transparent: true,
    opacity: style.baseAlpha,
    depthWrite: false,
    side: T.DoubleSide,
  })
  glassMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, outerBounds)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlassW;\nvarying vec3 vGlassN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlassW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGlassN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRoomMin;
        uniform vec3 uRoomMax;
        varying vec3 vGlassW;
        varying vec3 vGlassN;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        bool isWall = abs(vGlassN.y) < 0.35 && vGlassW.y > uRoomMin.y + 0.18 && vGlassW.y < uRoomMax.y - 0.18;
        bool onSouth = vGlassW.z > uRoomMax.z - 0.35;
        bool onEast  = vGlassW.x > uRoomMax.x - 0.35;
        bool onWest  = vGlassW.x < uRoomMin.x + 0.35;
        bool onNorthBay = vGlassW.z < uRoomMin.z + 0.35 && vGlassW.x > ${northCut.toFixed(2)};
        bool outerGlass = isWall && (onSouth || onEast || onWest || onNorthBay);
        if (outerGlass) {
          vec3 gV = vViewPosition / max(length(vViewPosition), 1e-4);
          float om = clamp(1.0 - abs(dot(normal, gV)), 0.0, 1.0);
          float gFres = om * om * om;
          vec2 gTile = abs(fract(vec2(vGlassW.x + vGlassW.z, vGlassW.y) / ${style.mullionPitch.toFixed(2)}) - 0.5);
          float mullion = smoothstep(0.478, 0.493, max(gTile.x, gTile.y));
          float bevel = smoothstep(0.490, 0.498, max(gTile.x, gTile.y));
          float mistEdge = ${humidity.toFixed(3)} * smoothstep(uRoomMin.y + 2.8, uRoomMin.y + 0.2, vGlassW.y);
          vec3 glassCol = vec3(${style.glassRgb.join(', ')}) + vec3(${style.fresnelRgb.join(', ')}) * (gFres + mistEdge * 0.7);
          outgoingLight = mix(glassCol, vec3(${style.mullionRgb.join(', ')}), mullion * 0.94);
          outgoingLight += vec3(${style.bevelRgb.join(', ')}) * bevel * 0.42;
          diffuseColor.a = clamp(${style.baseAlpha.toFixed(3)} + 0.36 * gFres + mistEdge * 0.24 + 0.86 * mullion, 0.0, 0.96);
        } else {
          outgoingLight = vec3(0.06, 0.072, 0.08) + outgoingLight * 0.28;
          diffuseColor.a = 1.0;
        }
        #include <opaque_fragment>`,
      )
  }

  const backingCutMat = new T.MeshStandardMaterial({ color: 0x0b0f10, roughness: 0.72, metalness: 0.08 })
  backingCutMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, outerBounds)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBackW;\nvarying vec3 vBackN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBackW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vBackN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRoomMin;
        uniform vec3 uRoomMax;
        varying vec3 vBackW;
        varying vec3 vBackN;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        bool isWall = abs(vBackN.y) < 0.35 && vBackW.y > uRoomMin.y + 0.18 && vBackW.y < uRoomMax.y - 0.18;
        bool onOuter = vBackW.z > uRoomMax.z - 0.35 || vBackW.x > uRoomMax.x - 0.35 || vBackW.x < uRoomMin.x + 0.35
                    || (vBackW.z < uRoomMin.z + 0.35 && vBackW.x > ${northCut.toFixed(2)});
        if (isWall && onOuter) discard;`,
      )
  }

  const swapped: { mesh: T.Mesh; original: T.Material; isBacking: boolean }[] = []
  shellRoot.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    const mat = node.material
    if (!(mat instanceof T.MeshStandardMaterial)) return
    const isBasalt = mat.name.startsWith('Basalt')
    const isBacking = mat.name.startsWith('Shadow')
    if (!isBasalt && !isBacking) return
    node.userData.spaceGlass = true
    swapped.push({ mesh: node, original: mat, isBacking })
  })

  return {
    apply(playing: boolean) {
      for (const item of swapped) {
        item.mesh.material = playing ? (item.isBacking ? backingCutMat : glassMat) : item.original
      }
    },
    dispose() {
      for (const item of swapped) item.mesh.material = item.original
      glassMat.dispose()
      backingCutMat.dispose()
    },
  }
}

/** Generate strictly-cleared exterior world positions outside the room's perimeter walls. */
function exteriorRingPositions(
  level: Chamber,
  count: number,
  minPad: number,
  maxPad: number,
  rng: () => number,
  excludeNorthWest = true,
): { x: number; z: number; nx: number; nz: number }[] {
  const [x0, , z0] = level.room.min
  const [x1, , z1] = level.room.max
  const spanX = x1 - x0
  const spanZ = z1 - z0
  const pts: { x: number; z: number; nx: number; nz: number }[] = []
  for (let i = 0; i < count; i++) {
    const side = i % 4
    const pad = minPad + rng() * (maxPad - minPad)
    let x = 0
    let z = 0
    let nx = 0
    let nz = 0
    if (side === 0) {
      x = x0 - 2 + rng() * (spanX + 4)
      z = z1 + pad
      nz = 1
    } else if (side === 1) {
      x = x1 + pad
      z = z0 - 2 + rng() * (spanZ + 4)
      nx = 1
    } else if (side === 2) {
      x = x0 - pad
      z = z0 - 2 + rng() * (spanZ + 4)
      nx = -1
    } else {
      const startX = excludeNorthWest ? x0 + spanX * 0.48 : x0 - 2
      x = startX + rng() * (x1 + 2 - startX)
      z = z0 - pad
      nz = -1
    }
    pts.push({ x, z, nx, nz })
  }
  return pts
}

/** Build a realistic branching tree crowned with layered alpha-cutout leafy branch cards. */
function createLeafyTree(
  height: number,
  crownRadius: number,
  trunkGeo: T.BufferGeometry,
  cardGeo: T.BufferGeometry,
  barkMat: T.Material,
  leafMat: T.Material,
  rng: () => number,
  cardCount = 14,
) {
  const tree = new T.Group()
  const trunkR = 0.7 + height * 0.06
  const trunk = new T.Mesh(trunkGeo, barkMat)
  trunk.scale.set(trunkR, height, trunkR)
  trunk.position.y = height * 0.5
  tree.add(trunk)

  // 3–4 angled upper branches supporting the leafy canopy
  const branchCount = 4
  for (let b = 0; b < branchCount; b++) {
    const ang = (b / branchCount) * Math.PI * 2 + rng() * 0.6
    const bLen = crownRadius * (0.75 + rng() * 0.4)
    const branch = new T.Mesh(trunkGeo, barkMat)
    branch.scale.set(trunkR * 0.45, bLen, trunkR * 0.45)
    branch.position.set(Math.cos(ang) * bLen * 0.32, height * 0.78 + bLen * 0.25, Math.sin(ang) * bLen * 0.32)
    branch.rotation.z = -Math.cos(ang) * 0.72
    branch.rotation.x = Math.sin(ang) * 0.72
    tree.add(branch)
  }

  // Layered crossed painted leaf-spray cards -> airy, sunlit botanical silhouettes
  for (let c = 0; c < cardCount; c++) {
    const card = new T.Mesh(cardGeo, leafMat)
    const layer = c / cardCount
    const ang = c * 2.39996 + rng() * 0.4
    const rad = crownRadius * (0.15 + 0.62 * Math.sqrt(layer))
    const cy = height * 0.76 + (0.55 - Math.abs(layer - 0.5)) * crownRadius * 1.15 + (rng() - 0.5) * 0.8
    const sc = crownRadius * (0.75 + rng() * 0.5)
    card.scale.set(sc, sc, sc)
    card.position.set(Math.cos(ang) * rad, cy, Math.sin(ang) * rad)
    card.rotation.order = 'YXZ'
    card.rotation.y = ang + (rng() - 0.5) * 1.2
    card.rotation.x = (rng() - 0.5) * 0.75
    card.rotation.z = (rng() - 0.5) * 0.55
    tree.add(card)
  }
  return tree
}

/**
 * Chamber 04 (The Span) — Sunlit Botanical Conservatory & Golden-Hour Garden.
 * Clear bronze-mullioned conservatory glass looking out onto terraced stone flowerbeds,
 * lacy painted olive/blossom trees, sunlit cumulus clouds, and drifting golden pollen.
 */
export function buildGardenConservatory(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cy = (y0 + y1) * 0.5
  const cz = (z0 + z1) * 0.5
  const rng = seededRandom(40421)

  const root = new T.Group()
  root.name = 'GardenConservatory'
  root.visible = false

  // 1. Golden-Hour Botanical Sky Dome (warm azure zenith, apricot horizon, drifting cumulus clouds, sunlit hills)
  const skyUniforms = { uTime: { value: 0 } }
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.05 + vec2(4.7, 2.3);
          a *= 0.48;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.3, 1.0);
        vec3 zenith = vec3(0.22, 0.45, 0.72);
        vec3 midSky = vec3(0.54, 0.72, 0.85);
        vec3 horizon = vec3(0.98, 0.80, 0.56);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, max(h, 0.0)));
        col = mix(col, zenith, smoothstep(0.22, 0.85, max(h, 0.0)));

        // Low golden afternoon sun
        vec3 sunDir = normalize(vec3(0.56, 0.24, 0.79));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.62) * (pow(sunDot, 110.0) * 1.5 + pow(sunDot, 9.0) * 0.30);

        // Soft drifting sunlit cumulus clouds
        if (d.y > 0.03) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
          float c1 = fbm(cuv);
          float c2 = fbm(cuv * 2.1 + vec2(c1 * 0.7, -uTime * 0.005));
          float cloud = smoothstep(0.46, 0.76, c1 * 0.68 + c2 * 0.32) * smoothstep(0.03, 0.18, d.y);
          vec3 cloudLit = mix(vec3(0.98, 0.93, 0.85), vec3(1.0, 0.90, 0.72), pow(sunDot, 2.0));
          vec3 cloudShade = vec3(0.60, 0.67, 0.76);
          col = mix(col, mix(cloudShade, cloudLit, smoothstep(0.35, 0.75, c2)), cloud * 0.84);
        }

        // Rolling sunlit botanical garden hills with subtle golden atmospheric perspective
        float az = atan(d.z, d.x);
        float hillFar = 0.065 + 0.045 * sin(az * 2.3 + 0.8) + 0.022 * sin(az * 6.1 - 1.2);
        float hillNear = 0.028 + 0.028 * sin(az * 3.7 - 0.5) + 0.014 * cos(az * 9.4 + 0.4);
        if (d.y < hillFar) {
          vec3 farHill = mix(vec3(0.34, 0.46, 0.40), vec3(0.60, 0.60, 0.48), pow(sunDot, 2.0) * 0.55);
          col = mix(col, farHill, smoothstep(hillFar, hillFar - 0.018, d.y));
        }
        if (d.y < hillNear) {
          vec3 nearHill = mix(vec3(0.16, 0.30, 0.18), vec3(0.30, 0.42, 0.24), smoothstep(-0.18, hillNear, d.y));
          col = mix(col, nearHill, smoothstep(hillNear, hillNear - 0.014, d.y));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyDome = new T.Mesh(new T.SphereGeometry(52, 40, 28), skyMat)
  skyDome.position.set(cx, cy, cz)
  skyDome.frustumCulled = false
  skyDome.renderOrder = -10
  root.add(skyDome)

  // 2. Exterior Garden Lawn & Limestone Planter Curbs
  const groundMat = new T.MeshStandardMaterial({ color: 0x3b5930, roughness: 0.94, metalness: 0.0 })
  const stoneMat = new T.MeshStandardMaterial({ color: 0x9b9284, roughness: 0.85, metalness: 0.04 })
  const ground = new T.Mesh(new T.RingGeometry(1.0, 48, 36), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(cx, y0 - 0.55, cz)
  root.add(ground)

  const curbGeoX = new T.BoxGeometry(x1 - x0 + 6.4, 0.68, 1.6)
  const curbGeoZ = new T.BoxGeometry(1.6, 0.68, z1 - z0 + 6.4)
  for (const [px, pz, geo] of [
    [cx, z1 + 1.5, curbGeoX],
    [cx, z0 - 1.5, curbGeoX],
    [x1 + 1.5, cz, curbGeoZ],
    [x0 - 1.5, cz, curbGeoZ],
  ] as [number, number, T.BufferGeometry][]) {
    const curb = new T.Mesh(geo, stoneMat)
    curb.position.set(px, y0 - 0.22, pz)
    root.add(curb)
  }

  // 3. Crisp Painted Leaf-Spray Textures (olive-emerald, sunlit sage, and soft flowering blossom)
  const oliveTex = makeLeafClusterTexture(['#2f5c2b', '#417335', '#588c42', '#6ea04f', '#244a22'], undefined, 41)
  const blossomTex = makeLeafClusterTexture(
    ['#3c6b34', '#508241', '#679950'],
    ['#fff3e6', '#f7c5b6', '#f9dce6'],
    42,
  )
  const fernTex = makePalmFrondTexture('#2f642c', '#74a84a', 43)

  const oliveMat = new T.MeshStandardMaterial({
    map: oliveTex,
    alphaTest: 0.42,
    roughness: 0.78,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const blossomMat = new T.MeshStandardMaterial({
    map: blossomTex,
    alphaTest: 0.42,
    roughness: 0.76,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const fernMat = new T.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.42,
    roughness: 0.76,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const barkMat = new T.MeshStandardMaterial({ color: 0x574333, roughness: 0.94, metalness: 0.0 })

  const trunkGeo = new T.CylinderGeometry(0.11, 0.24, 1.0, 8)
  const cardGeo = new T.PlaneGeometry(1.6, 1.6)
  const fernGeo = makeCurvedFrondGeometry(0.9, 1.9, 0.48)

  const swayItems: { obj: T.Object3D; phase: number; amp: number }[] = []

  // Trees placed with strict clearance (pad >= 4.6 m > crownRadius ~2.6 m) so zero leaves clip glass
  const treeCoords = exteriorRingPositions(level, 26, 4.8, 17.5, rng, true)
  for (let i = 0; i < treeCoords.length; i++) {
    const { x, z } = treeCoords[i]
    const h = 4.2 + rng() * 4.6
    const crownR = 1.9 + rng() * 1.15
    const tree = createLeafyTree(h, crownR, trunkGeo, cardGeo, barkMat, i % 4 === 1 ? blossomMat : oliveMat, rng, 14)
    tree.position.set(x, y0 - 0.55, z)
    root.add(tree)
    swayItems.push({ obj: tree, phase: rng() * Math.PI * 2, amp: 0.012 + rng() * 0.01 })
  }

  // Lush foreground conservatory flowerbeds & arching ferns right outside the glass (pad 1.6..4.4 m)
  const bedCoords = exteriorRingPositions(level, 40, 1.75, 4.8, rng, true)
  for (let i = 0; i < bedCoords.length; i++) {
    const { x, z } = bedCoords[i]
    const bush = new T.Group()
    if (i % 3 === 0) {
      // Arching fern rosette
      for (let f = 0; f < 6; f++) {
        const frond = new T.Mesh(fernGeo, fernMat)
        frond.rotation.order = 'YXZ'
        frond.rotation.y = (f / 6) * Math.PI * 2 + rng() * 0.3
        frond.rotation.x = 0.55 + rng() * 0.38
        const sc = 0.6 + rng() * 0.45
        frond.scale.set(sc, sc, sc)
        bush.add(frond)
      }
    } else {
      // Crossed flowering garden shrub cards
      const mat = i % 2 === 0 ? blossomMat : oliveMat
      for (let c = 0; c < 4; c++) {
        const card = new T.Mesh(cardGeo, mat)
        const sc = 0.75 + rng() * 0.55
        card.scale.set(sc, sc, sc)
        card.position.y = sc * 0.65
        card.rotation.y = (c / 4) * Math.PI + rng() * 0.4
        card.rotation.x = (rng() - 0.5) * 0.35
        bush.add(card)
      }
    }
    bush.position.set(x, y0 - 0.15, z)
    root.add(bush)
    swayItems.push({ obj: bush, phase: rng() * Math.PI * 2, amp: 0.018 })
  }

  // 4. Drifting Golden Pollen / Sun-Mote Particles outside the glass
  const moteCount = 260
  const motePos = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  const moteCoords = exteriorRingPositions(level, moteCount, 0.9, 12.5, rng, true)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = moteCoords[i].x
    motePos[i * 3 + 1] = y0 + 0.5 + rng() * (y1 - y0 + 2.5)
    motePos[i * 3 + 2] = moteCoords[i].z
    motePhase[i] = rng() * Math.PI * 2
  }
  const moteGeo = new T.BufferGeometry()
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3))
  moteGeo.setAttribute('aPhase', new T.BufferAttribute(motePhase, 1))
  const moteUniforms = { uTime: { value: 0 } }
  const moteMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 + aPhase) * 0.35;
        p.y += sin(uTime * 0.25 + aPhase * 1.7) * 0.28;
        p.z += cos(uTime * 0.30 + aPhase * 1.3) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(28.0 / max(-mv.z, 1.0), 1.5, 5.5);
        vAlpha = 0.45 + 0.45 * sin(uTime * 0.9 + aPhase * 2.1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float glow = exp(-dot(d, d) * 18.0);
        gl_FragColor = vec4(1.0, 0.88, 0.58, glow * vAlpha * 0.65);
      }`,
  })
  root.add(new T.Points(moteGeo, moteMat))

  // 5. Warm Golden-Hour Sunlight
  const sunLight = new T.DirectionalLight(0xffe0ad, 2.3)
  sunLight.position.set(cx + 28, cy + 16, cz + 36)
  root.add(sunLight)
  root.add(new T.HemisphereLight(0xa0c8ec, 0x3b5430, 1.25))

  const glass = createPerimeterGlass(level, shellRoot, {
    tintHex: 0xfff0d6,
    glassRgb: [0.08, 0.075, 0.055],
    fresnelRgb: [0.55, 0.46, 0.32],
    mullionRgb: [0.075, 0.065, 0.055],
    bevelRgb: [0.36, 0.30, 0.22],
    mullionPitch: 3.0,
    baseAlpha: 0.06,
  })

  scene.add(root)
  return {
    setPlayMode(playing: boolean) {
      root.visible = playing
      glass.apply(playing)
    },
    update(t: number) {
      skyUniforms.uTime.value = t
      moteUniforms.uTime.value = t
      for (const s of swayItems) {
        s.obj.rotation.z = Math.sin(t * 0.95 + s.phase) * s.amp
        s.obj.rotation.x = Math.cos(t * 0.72 + s.phase * 1.3) * s.amp * 0.6
      }
    },
    dispose() {
      glass.dispose()
      scene.remove(root)
      skyMat.dispose()
      skyDome.geometry.dispose()
      groundMat.dispose()
      stoneMat.dispose()
      barkMat.dispose()
      oliveTex.dispose()
      blossomTex.dispose()
      fernTex.dispose()
      oliveMat.dispose()
      blossomMat.dispose()
      fernMat.dispose()
      trunkGeo.dispose()
      cardGeo.dispose()
      fernGeo.dispose()
      moteGeo.dispose()
      moteMat.dispose()
    },
  }
}

/**
 * Chamber 07 (Velocity Inversion) — Misty Emerald Rainforest / Jungle Canopy Dome.
 * Towering branching rainforest trees with airy painted foliage canopies, curved tropical
 * palm fronds, leafy hanging lianas outside the mullions, layered humid mist & fireflies.
 */
export function buildJungleCanopy(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cy = (y0 + y1) * 0.5
  const cz = (z0 + z1) * 0.5
  const rng = seededRandom(70793)

  const root = new T.Group()
  root.name = 'JungleCanopy'
  root.visible = false

  // 1. Humid Tropical Rainforest Sky Dome
  const skyUniforms = { uTime: { value: 0 } }
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.08 + vec2(3.1, 6.4);
          a *= 0.48;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.35, 1.0);
        vec3 canopyTop = vec3(0.26, 0.54, 0.52);
        vec3 mistMid = vec3(0.56, 0.78, 0.68);
        vec3 deepMist = vec3(0.12, 0.28, 0.23);
        vec3 col = mix(deepMist, mistMid, smoothstep(-0.18, 0.22, h));
        col = mix(col, canopyTop, smoothstep(0.22, 0.85, h));

        vec3 sunDir = normalize(vec3(-0.46, 0.44, 0.77));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(0.96, 1.0, 0.76) * (pow(sunDot, 45.0) * 0.95 + pow(sunDot, 6.0) * 0.26);

        if (d.y > 0.0) {
          vec2 muv = d.xz / (d.y + 0.3) * 1.3 + vec2(uTime * 0.012, -uTime * 0.006);
          float m = fbm(muv);
          col = mix(col, vec3(0.84, 0.94, 0.86), smoothstep(0.45, 0.82, m) * 0.42 * smoothstep(0.0, 0.25, d.y));
        }

        float az = atan(d.z, d.x);
        float ridgeFar = 0.14 + 0.08 * sin(az * 2.1 + 1.1) + 0.04 * sin(az * 5.7 - 0.8);
        float ridgeMid = 0.06 + 0.055 * sin(az * 3.4 - 0.6) + 0.025 * cos(az * 11.0 + 0.5);
        float mistBand = exp(-pow((d.y - 0.04) * 9.0, 2.0)) * 0.48;
        if (d.y < ridgeFar) {
          col = mix(col, vec3(0.16, 0.32, 0.27), smoothstep(ridgeFar, ridgeFar - 0.025, d.y));
        }
        if (d.y < ridgeMid) {
          vec3 midCol = mix(vec3(0.06, 0.16, 0.11), vec3(0.12, 0.26, 0.18), smoothstep(-0.25, ridgeMid, d.y));
          col = mix(col, midCol, smoothstep(ridgeMid, ridgeMid - 0.02, d.y));
        }
        float mistNoise = fbm(vec2(az * 3.5 + uTime * 0.018, d.y * 8.0));
        col = mix(col, vec3(0.68, 0.86, 0.74), mistBand * (0.45 + 0.55 * mistNoise));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyDome = new T.Mesh(new T.SphereGeometry(52, 40, 28), skyMat)
  skyDome.position.set(cx, cy, cz)
  skyDome.frustumCulled = false
  skyDome.renderOrder = -10
  root.add(skyDome)

  const floorMat = new T.MeshStandardMaterial({ color: 0x142818, roughness: 0.96, metalness: 0.0 })
  const jungleFloor = new T.Mesh(new T.RingGeometry(1.0, 48, 36), floorMat)
  jungleFloor.rotation.x = -Math.PI / 2
  jungleFloor.position.set(cx, y0 - 0.8, cz)
  root.add(jungleFloor)

  // 2. Crisp Painted Rainforest Textures (dense emerald foliage, arched palm fronds, trailing lianas)
  const canopyTex = makeLeafClusterTexture(['#173f20', '#215728', '#2d6e30', '#3f8438', '#123219'], undefined, 71)
  const palmTex = makePalmFrondTexture('#1b4f24', '#4e8f3c', 72)
  const vineTex = makeVineTexture(73)

  const canopyMat = new T.MeshStandardMaterial({
    map: canopyTex,
    alphaTest: 0.42,
    roughness: 0.78,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const palmMat = new T.MeshStandardMaterial({
    map: palmTex,
    alphaTest: 0.42,
    roughness: 0.74,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const vineMat = new T.MeshStandardMaterial({
    map: vineTex,
    alphaTest: 0.42,
    roughness: 0.80,
    metalness: 0.0,
    side: T.DoubleSide,
  })
  const barkMat = new T.MeshStandardMaterial({ color: 0x3b2d21, roughness: 0.95, metalness: 0.0 })

  const trunkGeo = new T.CylinderGeometry(0.18, 0.46, 1.0, 8)
  const cardGeo = new T.PlaneGeometry(2.2, 2.2)
  const frondGeo = makeCurvedFrondGeometry(1.65, 3.8, 1.15)
  const vineGeo = new T.PlaneGeometry(1.35, 1.0)
  vineGeo.translate(0, -0.5, 0)

  const swayItems: { obj: T.Object3D; phase: number; amp: number }[] = []

  // 3. Towering Rainforest Canopy Trees — strictly cleared (pad >= 6.8 m > max crown reach ~4.2 m)
  const treeCoords = exteriorRingPositions(level, 28, 7.0, 20.5, rng, true)
  for (let i = 0; i < treeCoords.length; i++) {
    const { x, z } = treeCoords[i]
    const h = 15.0 + rng() * 11.0
    const crownR = 2.8 + rng() * 1.4
    const tree = createLeafyTree(h, crownR, trunkGeo, cardGeo, barkMat, canopyMat, rng, 16)
    tree.position.set(x, y0 - 0.8, z)
    root.add(tree)
    swayItems.push({ obj: tree, phase: rng() * Math.PI * 2, amp: 0.008 + rng() * 0.007 })
  }

  // 4. Curved Tropical Palm Frond Clusters strictly outside the glass (pad >= 3.8 m)
  const palmCoords = exteriorRingPositions(level, 36, 4.0, 9.5, rng, true)
  for (let i = 0; i < palmCoords.length; i++) {
    const { x, z } = palmCoords[i]
    const cluster = new T.Group()
    const py = y0 + 1.5 + rng() * ((y1 - y0) * 0.65)
    const frondCount = 6 + Math.floor(rng() * 3)
    for (let f = 0; f < frondCount; f++) {
      const frond = new T.Mesh(frondGeo, palmMat)
      frond.rotation.order = 'YXZ'
      frond.rotation.y = (f / frondCount) * Math.PI * 2 + rng() * 0.35
      frond.rotation.x = 0.55 + rng() * 0.45
      const sc = 0.68 + rng() * 0.55
      frond.scale.set(sc, sc, sc)
      cluster.add(frond)
    }
    cluster.position.set(x, py, z)
    root.add(cluster)
    swayItems.push({ obj: cluster, phase: rng() * Math.PI * 2, amp: 0.02 + rng() * 0.014 })
  }

  // 5. Lush Leafy Hanging Lianas draped outside the glass mullions (pad 1.2..2.8 m, oriented parallel to wall)
  const vineCoords = exteriorRingPositions(level, 32, 1.35, 3.0, rng, true)
  for (let i = 0; i < vineCoords.length; i++) {
    const { x, z, nx, nz } = vineCoords[i]
    const vine = new T.Group()
    const len = 5.5 + rng() * 9.5
    const stripA = new T.Mesh(vineGeo, vineMat)
    stripA.scale.set(1, len, 1)
    stripA.rotation.y = Math.atan2(nx, nz) + (rng() - 0.5) * 0.5
    vine.add(stripA)
    const stripB = new T.Mesh(vineGeo, vineMat)
    stripB.scale.set(0.85, len * 0.92, 1)
    stripB.rotation.y = stripA.rotation.y + Math.PI * 0.42
    vine.add(stripB)
    vine.position.set(x, y1 - 0.1, z)
    root.add(vine)
    swayItems.push({ obj: vine, phase: rng() * Math.PI * 2, amp: 0.024 + rng() * 0.015 })
  }

  // 6. Floating Humid Mist & Emerald-Gold Canopy Firefly Motes
  const moteCount = 300
  const motePos = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  const moteCoords = exteriorRingPositions(level, moteCount, 1.1, 13.5, rng, true)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = moteCoords[i].x
    motePos[i * 3 + 1] = y0 + 1.0 + rng() * (y1 - y0)
    motePos[i * 3 + 2] = moteCoords[i].z
    motePhase[i] = rng() * Math.PI * 2
  }
  const moteGeo = new T.BufferGeometry()
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3))
  moteGeo.setAttribute('aPhase', new T.BufferAttribute(motePhase, 1))
  const moteUniforms = { uTime: { value: 0 } }
  const moteMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.42 + aPhase) * 0.45;
        p.y += cos(uTime * 0.31 + aPhase * 1.5) * 0.35;
        p.z += cos(uTime * 0.38 + aPhase * 1.2) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(32.0 / max(-mv.z, 1.0), 1.8, 6.0);
        vAlpha = 0.35 + 0.55 * sin(uTime * 1.3 + aPhase * 2.4);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float glow = exp(-dot(d, d) * 16.0);
        gl_FragColor = vec4(0.74, 1.0, 0.62, glow * vAlpha * 0.62);
      }`,
  })
  root.add(new T.Points(moteGeo, moteMat))

  // 7. Tropical Canopy Sunlight & Humid Emerald Fill
  const sunLight = new T.DirectionalLight(0xe4f7be, 2.2)
  sunLight.position.set(cx - 24, cy + 28, cz + 32)
  root.add(sunLight)
  root.add(new T.HemisphereLight(0x88c8b0, 0x18301c, 1.35))

  const glass = createPerimeterGlass(level, shellRoot, {
    tintHex: 0xb8e6d2,
    glassRgb: [0.04, 0.085, 0.072],
    fresnelRgb: [0.26, 0.48, 0.40],
    mullionRgb: [0.045, 0.062, 0.052],
    bevelRgb: [0.22, 0.34, 0.28],
    mullionPitch: 3.4,
    baseAlpha: 0.07,
    humidityBand: 0.28,
  })

  scene.add(root)
  return {
    setPlayMode(playing: boolean) {
      root.visible = playing
      glass.apply(playing)
    },
    update(t: number) {
      skyUniforms.uTime.value = t
      moteUniforms.uTime.value = t
      for (const s of swayItems) {
        s.obj.rotation.z = Math.sin(t * 1.05 + s.phase) * s.amp
        s.obj.rotation.x = Math.cos(t * 0.78 + s.phase * 1.4) * s.amp * 0.65
      }
    },
    dispose() {
      glass.dispose()
      scene.remove(root)
      skyMat.dispose()
      skyDome.geometry.dispose()
      floorMat.dispose()
      barkMat.dispose()
      canopyTex.dispose()
      palmTex.dispose()
      vineTex.dispose()
      canopyMat.dispose()
      palmMat.dispose()
      vineMat.dispose()
      trunkGeo.dispose()
      cardGeo.dispose()
      frondGeo.dispose()
      vineGeo.dispose()
      moteGeo.dispose()
      moteMat.dispose()
    },
  }
}

/** Dispatches exterior panoramic glass biomes for featured chambers. */
export function buildChamberBiome(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle | null {
  if (level.id === 'chamber08') return buildSpaceObservatory(scene, level, shellRoot)
  if (level.id === 'chamber04') return buildGardenConservatory(scene, level, shellRoot)
  if (level.id === 'chamber07') return buildJungleCanopy(scene, level, shellRoot)
  return null
}
