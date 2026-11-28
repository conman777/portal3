import * as T from 'three'
import type { Chamber } from '../levels/schema'

/**
 * Chamber 08 (The Paradox Core) — Deep Space Orbital Observatory theme.
 * Surrounds the chamber with a high-detail procedural deep-space starfield,
 * subtle cosmic nebula, and a sunlit ringed gas giant, while converting the
 * chamber's outer dark basalt wall bays into clear reinforced architectural
 * glass with structural mullions (keeping all white portalable panels, floors,
 * and observation room solid and readable).
 */
export function buildSpaceObservatory(scene: T.Scene, level: Chamber, shellRoot: T.Object3D) {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cy = (y0 + y1) * 0.5
  const cz = (z0 + z1) * 0.5

  const spaceGroup = new T.Group()
  spaceGroup.name = 'SpaceObservatory'
  spaceGroup.visible = false

  // 1. Procedural Deep-Space Skybox Dome (stars + dusty Milky Way nebula + ringed planet + sun limb)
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

      float hash31(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      vec3 hash33(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }

      float vnoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
              mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
              mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
          f.z);
      }

      float fbm(vec3 p) {
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.05 + vec3(7.1, 3.7, 5.3);
          a *= 0.48;
        }
        return v;
      }

      vec3 starLayer(vec3 d, float scale, float density) {
        vec3 p = d * scale;
        vec3 cell = floor(p);
        vec3 f = fract(p) - 0.5;
        vec3 rnd = hash33(cell);
        vec3 offset = (rnd - 0.5) * 0.72;
        float dist = length(f - offset);
        float thresh = step(density, rnd.z);
        float core = exp(-dist * dist * 160.0) * thresh;
        float twinkle = 0.88 + 0.12 * sin(uTime * (1.2 + rnd.x * 2.5) + rnd.y * 6.283);
        vec3 tint = mix(vec3(0.72, 0.85, 1.0), vec3(1.0, 0.86, 0.68), rnd.x);
        return tint * core * (0.45 + 1.35 * pow(rnd.y, 2.0)) * twinkle;
      }

      void main() {
        vec3 d = normalize(vDir);
        // Deep cosmic vacuum base
        vec3 col = vec3(0.004, 0.007, 0.014);

        // Tilted galactic plane & subtle dusty emission nebula
        vec3 gDir = normalize(vec3(d.x * 0.82 - d.y * 0.57, d.x * 0.57 + d.y * 0.82, d.z));
        float band = exp(-abs(gDir.y) * 4.2);
        float n1 = fbm(gDir * 3.1 + vec3(0.0, uTime * 0.002, 0.0));
        float n2 = fbm(gDir * 6.4 + vec3(n1 * 1.4));
        float dust = smoothstep(0.38, 0.72, fbm(gDir * 8.2 + vec3(4.2)));
        vec3 nebA = vec3(0.032, 0.088, 0.135) * pow(n1, 1.8);
        vec3 nebB = vec3(0.115, 0.068, 0.038) * pow(n2, 2.4) * (1.0 - dust * 0.6);
        col += (nebA + nebB) * band * (1.0 - dust * 0.55);

        // Multi-scale crisp starfield
        col += starLayer(d, 115.0, 0.84) * 1.15;
        col += starLayer(d, 210.0, 0.88) * 0.65;
        col += starLayer(d, 58.0,  0.94) * 1.75;

        // Distant star / sun directional glow in upper-south-west
        vec3 sunDir = normalize(vec3(-0.55, 0.38, 0.74));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.72) * (pow(sunDot, 220.0) * 1.6 + pow(sunDot, 16.0) * 0.09);

        // Sunlit Ringed Gas Giant visible outside the south-east glass wall
        vec3 pDir = normalize(vec3(0.42, 0.16, 0.89));
        float pAng = acos(clamp(dot(d, pDir), -1.0, 1.0));
        float pRad = 0.21;
        // Build local planet basis
        vec3 pUp = normalize(vec3(-0.18, 0.96, -0.10));
        vec3 pRight = normalize(cross(pUp, pDir));
        pUp = normalize(cross(pDir, pRight));

        // Ray-ring intersection in planet-local coordinates (planet at dist 1.0, radius sin(pRad))
        float R = sin(pRad);
        vec3 ringN = normalize(pUp * 0.92 + pRight * 0.28 + pDir * 0.26);
        float denom = dot(d, ringN);
        vec3 ringCol = vec3(0.0);
        float ringAlpha = 0.0;
        float ringFront = 0.0;
        if (abs(denom) > 0.001) {
          float tRing = dot(pDir, ringN) / denom;
          if (tRing > 0.0) {
            vec3 hit = d * tRing - pDir;
            float rDist = length(hit) / R;
            if (rDist > 1.32 && rDist < 2.38) {
              float bands = 0.55 + 0.45 * sin(rDist * 46.0) * cos(rDist * 19.0);
              float cassini = 1.0 - 0.82 * exp(-pow((rDist - 1.88) * 28.0, 2.0));
              float edgeFade = smoothstep(1.32, 1.42, rDist) * (1.0 - smoothstep(2.24, 2.38, rDist));
              // Shadow of planet cast onto back of rings
              float sProj = dot(hit, sunDir);
              vec3 sPerp = hit - sunDir * sProj;
              float shadow = sProj < 0.0 ? smoothstep(R * 0.94, R * 1.04, length(sPerp)) : 1.0;
              ringCol = mix(vec3(0.42, 0.36, 0.30), vec3(0.76, 0.68, 0.56), bands) * (0.12 + 0.88 * shadow);
              ringAlpha = edgeFade * cassini * (0.42 + 0.32 * bands);
              ringFront = step(tRing, 1.0);
            }
          }
        }

        // Back half of rings behind planet
        if (ringAlpha > 0.0 && ringFront < 0.5) {
          col = mix(col, ringCol, ringAlpha);
        }

        // Planet body
        if (pAng < pRad) {
          vec3 pOff = d - pDir * dot(d, pDir);
          float u = dot(pOff, pRight) / R;
          float v = dot(pOff, pUp) / R;
          float z = sqrt(max(0.0, 1.0 - u * u - v * v));
          vec3 n = normalize(pRight * u + pUp * v - pDir * z);
          float ndl = max(dot(n, sunDir), 0.0);
          float lat = v * 4.5 + 0.25 * fbm(n * 4.5 + vec3(0.0, uTime * 0.005, 0.0));
          vec3 pSurf = mix(vec3(0.14, 0.22, 0.30), vec3(0.56, 0.46, 0.36), 0.5 + 0.5 * sin(lat * 3.2));
          pSurf = mix(pSurf, vec3(0.78, 0.74, 0.68), smoothstep(0.4, 0.9, fbm(n * 8.0)));
          float limb = pow(1.0 - z, 3.0);
          vec3 atmo = vec3(0.28, 0.62, 0.95) * limb * (0.25 + 0.75 * ndl);
          col = pSurf * (0.03 + 0.97 * pow(ndl, 0.85)) + atmo;
        }

        // Front half of rings crossing in front of planet
        if (ringAlpha > 0.0 && ringFront > 0.5) {
          col = mix(col, ringCol, ringAlpha);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyDome = new T.Mesh(new T.SphereGeometry(52, 48, 32), skyMat)
  skyDome.position.set(cx, cy, cz)
  skyDome.frustumCulled = false
  skyDome.renderOrder = -10
  spaceGroup.add(skyDome)

  // 2. Convert Chamber 08's outer Basalt / Shadow-joint wall surfaces into realistic
  // reinforced clear architectural space-station glass (keeping floors, piers, observatory,
  // ceiling, and white Porcelain enamel portalable panels 100% solid and readable).
  const spaceGlassMat = new T.MeshPhysicalMaterial({
    color: 0x9cd0e6,
    roughness: 0.055,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    ior: 1.52,
    reflectivity: 0.96,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
    side: T.FrontSide,
  })
  const outerBounds = {
    uRoomMin: { value: new T.Vector3(x0, y0, z0) },
    uRoomMax: { value: new T.Vector3(x1, y1, z1) },
  }
  spaceGlassMat.onBeforeCompile = (shader) => {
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
        // Strictly flat inward-facing outer perimeter walls (prevents panel frames & actuator cylinders turning glassy/Z-fighting)
        bool inHeight = vGlassW.y > uRoomMin.y + 0.18 && vGlassW.y < uRoomMax.y - 0.18;
        bool onSouth = abs(vGlassW.z - uRoomMax.z) < 0.08 && vGlassN.z < -0.92;
        bool onEast  = abs(vGlassW.x - uRoomMax.x) < 0.08 && vGlassN.x < -0.92;
        bool onWest  = abs(vGlassW.x - uRoomMin.x) < 0.08 && vGlassN.x > 0.92;
        bool onNorthBay = abs(vGlassW.z - uRoomMin.z) < 0.08 && vGlassN.z > 0.92 && vGlassW.x > 12.8;
        bool outerGlass = inHeight && (onSouth || onEast || onWest || onNorthBay);
        // Antialias the mullion grid by its screen footprint (see biome-domes).
        vec2 gCoord = vec2(vGlassW.x + vGlassW.z, vGlassW.y) / 3.25;
        float gAA = min(length(fwidth(gCoord)), 0.25);
        if (outerGlass) {
          vec3 gV = vViewPosition / max(length(vViewPosition), 1e-4);
          float gFres = pow(max(0.0, 1.0 - abs(dot(normal, gV))), 3.0);
          vec2 gTile = abs(fract(gCoord) - 0.5);
          float fade = 1.0 - smoothstep(0.02, 0.08, gAA);
          float mullion = smoothstep(0.478 - gAA, 0.493 + gAA * 0.5, max(gTile.x, gTile.y)) * mix(0.55, 1.0, fade);
          float bevel = smoothstep(0.490 - gAA, 0.498 + gAA * 0.5, max(gTile.x, gTile.y)) * fade;
          outgoingLight = mix(vec3(0.05, 0.12, 0.17) + vec3(0.24, 0.44, 0.58) * gFres, vec3(0.035, 0.048, 0.06), mullion * 0.92);
          outgoingLight += vec3(0.22, 0.36, 0.44) * bevel * 0.45;
          diffuseColor.a = clamp(0.08 + 0.42 * gFres + 0.84 * mullion, 0.0, 0.96);
        } else {
          // Keep non-perimeter basalt (piers, ceiling, observatory wall, recessed frames) solid dark basalt
          outgoingLight = vec3(0.055, 0.072, 0.088) + outgoingLight * 0.25;
          diffuseColor.a = 1.0;
        }
        #include <opaque_fragment>`,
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

  // Shadow-joint backing behind outer glass walls is discarded in play mode so stars shine cleanly through
  const backingCutMat = new T.MeshStandardMaterial({ color: 0x090d10, roughness: 0.72, metalness: 0.08,
    // Match the glass's push-back so the recessed joint backing stays behind the
    // wall face. Without it, grazing views let the backing win the depth test and
    // the inner walls broke into 20-40 cm black stair-steps.
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })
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
                    || (vBackW.z < uRoomMin.z + 0.35 && vBackW.x > 12.8);
        if (isWall && onOuter) discard;`,
      )
  }

  scene.add(spaceGroup)

  return {
    setPlayMode(playing: boolean) {
      spaceGroup.visible = playing
      for (const item of swapped) {
        item.mesh.material = playing ? (item.isBacking ? backingCutMat : spaceGlassMat) : item.original
      }
    },
    update(t: number) {
      skyUniforms.uTime.value = t
    },
    dispose() {
      scene.remove(spaceGroup)
      skyDome.geometry.dispose()
      skyMat.dispose()
      spaceGlassMat.dispose()
      backingCutMat.dispose()
    },
  }
}
