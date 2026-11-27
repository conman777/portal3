import * as T from 'three'
import { distance, frame, inOpening, oblique, RX, RY, transfer, type ColorKey, type Gate, type Pair } from './math'
import { QUALITY_CONFIGS, getActiveQualityTier, type QualityTier } from '../scene/quality'

export function acceptsPortalArea(tier: QualityTier, depth: number, pixels: number) {
  const config = QUALITY_CONFIGS[tier]
  return pixels > 0 && depth < config.portalLevels && (depth === 0 || pixels >= config.minPixels)
}
export const portalColors = { blue: 0x22b8ff, red: 0xff5a1f }
const keys = ['blue', 'red'] as const
export function composerSamplesForTier(maxSamples: number, tier: QualityTier) {
  if (tier === 'low' || tier === 'medium') return 0
  return Math.min(maxSamples, tier === 'ultra' ? 4 : 2)
}
export function targetSettings(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const counts = (format: number): number[] =>
    Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? [])
  const depth = counts(gl.DEPTH_COMPONENT24)
  const supported = counts(hdr ? gl.RGBA16F : gl.RGBA8).filter(n => depth.includes(n))
  const samples = supported.find(n => n <= 4) ?? 0
  const compactSamples = supported.find(n => n <= 2) ?? 0
  return { type: hdr ? T.HalfFloatType : T.UnsignedByteType, samples, compactSamples }
}
function aperture(key: ColorKey, settings: ReturnType<typeof targetSettings>) {
  const targets: T.WebGLRenderTarget[] = []
  function target(depth: number) {
    const samples = depth === 0 ? (getActiveQualityTier() === 'ultra' ? settings.samples : settings.compactSamples) : 0
    const existing = targets[depth]
    if (existing) {
      if (existing.samples !== samples) { existing.dispose(); existing.samples = samples }
      return existing
    }
    return targets[depth] = new T.WebGLRenderTarget(1, 1, {
      type: settings.type, samples,
      colorSpace: T.LinearSRGBColorSpace,
    })
  }
  const surface = new T.ShaderMaterial({
    uniforms: {
      view: { value: null as T.Texture | null },
      linked: { value: false },
      targetViewport: { value: new T.Vector4(0, 0, 1, 1) },
      mirrorPass: { value: false },
      eyeProjection: { value: new T.Matrix4() },
      ink: { value: new T.Color(portalColors[key]) },
      flare: { value: new T.Color(key === 'blue' ? 0x7ce0ff : 0xff9a3c) },
      time: { value: 0 },
      opening: { value: 0 },
    },
    vertexShader: `uniform vec4 targetViewport; uniform bool mirrorPass; uniform mat4 eyeProjection; varying vec4 clip; varying vec2 uv0;
      void main(){uv0=uv*2.-1.; clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;
        clip.xy=clip.xy*targetViewport.zw + (2.*targetViewport.xy+targetViewport.zw-1.)*clip.w;
        if(mirrorPass)clip=eyeProjection*modelMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D view; uniform bool linked; uniform vec3 ink,flare; uniform float time,opening;
      varying vec4 clip; varying vec2 uv0;
      void main(){
        float r=length(uv0);
        if(r>1.) discard;
        vec2 screen=clip.xy/max(1e-4,clip.w)*.5+.5;
        bool hasView=linked && clip.w>0. && all(greaterThanEqual(screen,vec2(0.))) && all(lessThanEqual(screen,vec2(1.)));
        float a=atan(uv0.y,uv0.x)+(1.-r)*opening*10.;
        vec3 col;
        if(hasView){
          col=texture2D(view,screen).rgb;
          // Subtle luminous inner edge bleed grounds the spatial window into its rim.
          float innerGlow=smoothstep(.68,.92,r);
          col+=ink*innerGlow*innerGlow*.26;
        } else {
          // Swirling Aperture energy membrane when only one portal is active.
          float swirl1=.5+.5*sin(3.*a-time*2.6+7.5*r+.8*sin(2.*a+time*1.3));
          float swirl2=.5+.5*sin(6.*a+time*3.8-12.*r);
          float depth=1.-smoothstep(0.,.95,r);
          col=mix(ink*.36,flare,.22+.38*swirl1+.22*swirl2)*(.72+.55*depth);
          col+=vec3(.35,.42,.48)*pow(swirl1*swirl2,3.)*depth;
        }
        // Expanding plasma shockwave as the portal rips open.
        if(opening>.002){
          float front=1.-opening*.92;
          float shock=exp(-48.*abs(r-front))*opening;
          col+=(flare*1.6+vec3(1.4,1.3,1.2))*shock;
        }
        if(r>.72){
          float w1=sin(5.*a-time*3.6+.75*sin(3.*a+time*1.4));
          float w2=sin(8.*a+time*5.1+22.*(1.-r));
          float w3=sin(13.*a-time*6.8-16.*(1.-r));
          float lip=.928+.011*w1+.005*w2+.0025*w3;
          float d=r-lip;
          float tongue=exp(-abs(d+.056+.042*w1)*98.)*(.78+.22*w3);
          float eddy=exp(-abs(d+.028+.021*w2)*155.);
          float core=exp(-abs(d)*195.);
          float corona=exp(-abs(d-.019)*48.);
          // Dark scorch rim at the very outer edge anchors the portal into the panel.
          float scorch=smoothstep(.018,.052,d);
          col=mix(col,ink*.68,smoothstep(-.052,.005,d));
          col=mix(col,col*.18,scorch*.78);
          col+=ink*(1.42*tongue+1.85*corona)+flare*(1.5*eddy+1.15*core)+vec3(1.9,1.72,1.5)*core;
          if(d>.054+.004*w2) discard;
        }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(RX * 2, RY * 2), surface)
  const light = new T.PointLight(portalColors[key], 0, 7.5)
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (camera.userData.portalViewport) surface.uniforms.targetViewport.value.copy(camera.userData.portalViewport)
    else surface.uniforms.targetViewport.value.set(0, 0, 1, 1)
    surface.uniforms.mirrorPass.value = camera.userData.deckReflection === true
    mesh.material.depthTest = camera !== mesh.userData.crossingEye
  }
  mesh.visible = false
  return { mesh, target, targets, surface, light, opened: 0 }
}
// Only pixels behind the entry aperture can be sampled by its parent camera.
const corner = new T.Vector4()
const clipMatrix = new T.Matrix4()
type Bounds = Pick<T.WebGLRenderTarget, 'width' | 'height' | 'scissor' | 'viewport' | 'scissorTest'>
function apertureScissor(rt: Bounds, parent: T.Camera, mesh: T.Mesh, previous?: T.WebGLRenderTarget) {
  clipMatrix.multiplyMatrices(parent.projectionMatrix, parent.matrixWorldInverse).multiply(mesh.matrixWorld)
  let left = 1, right = -1, bottom = 1, top = -1
  rt.scissorTest = true
  for (const x of [-RX, RX]) for (const y of [-RY, RY]) {
    corner.set(x,y,0,1).applyMatrix4(clipMatrix)
    if (corner.w <= .025) {
      left = bottom = -1
      right = top = 1
      break
    }
    left = Math.min(left,corner.x/corner.w)
    right = Math.max(right,corner.x/corner.w)
    bottom = Math.min(bottom,corner.y/corner.w)
    top = Math.max(top,corner.y/corner.w)
  }
  // A nested aperture is only visible through the portion retained by its parent.
  if (previous) {
    const box = previous.scissor
    left = Math.max(left, 2*box.x/previous.width-1)
    right = Math.min(right, 2*(box.x+box.z)/previous.width-1)
    bottom = Math.max(bottom, 2*box.y/previous.height-1)
    top = Math.min(top, 2*(box.y+box.w)/previous.height-1)
  }
  const x = Math.max(0,Math.floor((left+1)*.5*rt.width)-2)
  const y = Math.max(0,Math.floor((bottom+1)*.5*rt.height)-2)
  const endX = Math.min(rt.width,Math.ceil((right+1)*.5*rt.width)+2)
  const endY = Math.min(rt.height,Math.ceil((top+1)*.5*rt.height)+2)
  rt.scissor.set(x,y,Math.max(0,endX-x),Math.max(0,endY-y))
  rt.viewport.copy(rt.scissor)
  return rt.scissor.z > 0 && rt.scissor.w > 0
}
export class GateDisplay {
  private bounds: Bounds = {width: 1, height: 1, scissor: new T.Vector4(), viewport: new T.Vector4(), scissorTest: true}
  private width = 1
  private height = 1
  private gates
  private frustum = new T.Frustum()
  private matrix = new T.Matrix4()
  private plane = new T.Plane()
  private cameraPlane = new T.Plane()
  private point = new T.Vector3()
  private normal = new T.Vector3()
  private cameras = Array.from({ length: 3 }, () => new T.PerspectiveCamera())
  private bakedMap = new Map<T.MeshStandardMaterial, T.MeshBasicMaterial>()
  private bakedShell: { mesh: T.Mesh; original: T.MeshStandardMaterial; fast: T.MeshBasicMaterial }[] = []
  constructor(scene: T.Scene, renderer: T.WebGLRenderer) {
    for (const [depth,cam] of this.cameras.entries()) {
      cam.userData.portalDepth = depth
      cam.layers.enable(1)
      cam.userData.portalViewport = new T.Vector4()
    }
    const settings = targetSettings(renderer)
    this.gates = { blue: aperture('blue', settings), red: aperture('red', settings) }
    for (const { mesh, light } of Object.values(this.gates)) scene.add(mesh, light)
    // Cache lightweight baked shell materials for distant nested (depth >= 1) portal views.
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const original = node.material
      if (!(original instanceof T.MeshStandardMaterial) || !original.lightMap) return
      let fast = this.bakedMap.get(original)
      if (!fast) {
        fast = new T.MeshBasicMaterial({
          map: original.map,
          color: original.color,
          lightMap: original.lightMap,
          lightMapIntensity: original.lightMapIntensity,
          side: original.side,
        })
        this.bakedMap.set(original, fast)
      }
      this.bakedShell.push({ mesh: node, original, fast })
    })
  }
  warm(r: T.WebGLRenderer, scene: T.Scene, eye: T.Camera) {
    if (!this.bakedShell.length) return
    const prev = r.getRenderTarget()
    try {
      for (const part of this.bakedShell) part.mesh.material = part.fast
      r.compile(scene, eye)
    } finally {
      for (const part of this.bakedShell) part.mesh.material = part.original
      r.setRenderTarget(prev)
    }
  }
  dispose() {
    for (const mat of this.bakedMap.values()) mat.dispose()
    for (const item of Object.values(this.gates)) {
      item.targets.forEach((target) => target.dispose())
      item.surface.dispose()
      item.mesh.geometry.dispose()
    }
  }
  set(key: ColorKey, g: Gate | null, flight = 0) {
    const item = this.gates[key]
    item.mesh.visible = !!g
    item.light.intensity = g ? 17 : 0
    item.opened = performance.now() / 1000 + flight
    if (g) {
      const n = new T.Vector3(...g.panel.normal)
      frame(g).decompose(item.mesh.position, item.mesh.quaternion, item.mesh.scale)
      item.mesh.position.addScaledVector(n, 0.023)
      item.light.position.copy(g.center).addScaledVector(n, 0.48)
    }
  }
  visibility(pair: Pair, hidden: ReadonlySet<string> | null) {
    for (const key of keys) {
      const g = pair[key],
        item = this.gates[key]
      item.mesh.visible = !!g && !hidden?.has(g.panel.wall)
      item.light.intensity = item.mesh.visible ? 17 : 0
      item.surface.uniforms.linked.value = false
    }
  }
  resize(width: number, height: number) {
    this.width = width
    this.height = height
  }
  render(r: T.WebGLRenderer, scene: T.Scene, eye: T.PerspectiveCamera, pair: Pair, time: number) {
    for (const k of keys) {
      const item = this.gates[k],
        t = T.MathUtils.clamp((time - item.opened) / 0.22, 0.001, 1)
      item.mesh.scale.set(1 - (1 - t) ** 3, Math.sin((t * Math.PI) / 2), 1)
      item.surface.uniforms.opening.value = (1 - t) ** 2
      item.surface.uniforms.time.value = time
      item.surface.uniforms.linked.value = false
      if (item.mesh.visible) {
        const phase = k === 'blue' ? 0 : 2.1
        const pulse = 15.2 + 2.1 * Math.sin(time * 6.7 + phase) + 0.9 * Math.sin(time * 13.4 - phase)
        item.light.intensity = pulse * Math.min(1, t * 1.4) + (1 - t) ** 2 * 14
      } else {
        item.light.intensity = 0
      }
      item.mesh.userData.crossingEye = null
      item.mesh.renderOrder = 0
    }
    if (!pair.blue || !pair.red) return
    eye.updateMatrixWorld()
    for (const item of Object.values(this.gates))
      item.surface.uniforms.eyeProjection.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    const visible = (cam: T.PerspectiveCamera, mesh: T.Mesh) =>
      this.frustum
        .setFromProjectionMatrix(
          this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
        )
        .intersectsObject(mesh)
    for (const k of keys) {
      const entry = pair[k]!,
        other = k === 'blue' ? 'red' : 'blue',
        exit = pair[other]!,
        item = this.gates[k]
      item.mesh.updateMatrixWorld()
      const d = distance(eye.position, entry)
      const nearCrossing = d > 0 && d < 0.12 && inOpening(eye.position, entry)
      item.mesh.userData.crossingEye = nearCrossing ? eye : null
      item.mesh.renderOrder = nearCrossing ? 2 : 0
      if (d <= 0 || !visible(eye, item.mesh)) continue
      const transform = transfer(entry, exit)
      const n = this.normal.fromArray(exit.panel.normal)
      const plane = this.plane.setFromNormalAndCoplanarPoint(
        n,
        this.point.copy(exit.center).addScaledVector(n, 0.025),
      )
      let parent = eye,
        depth = 0
      const tier = getActiveQualityTier(), config = QUALITY_CONFIGS[tier]
      for (const cam of this.cameras) {
        if (depth >= config.portalLevels) break
        this.matrix.multiplyMatrices(transform,parent.matrixWorld).decompose(cam.position, cam.quaternion, cam.scale)
        cam.updateMatrixWorld()
        cam.projectionMatrix.copy(eye.projectionMatrix)
        cam.projectionMatrixInverse.copy(eye.projectionMatrixInverse)
        if (!oblique(cam, this.cameraPlane.copy(plane).applyMatrix4(cam.matrixWorldInverse))) break
        const scale = Math.min(1, config.portalWidth / this.width) * [1, .66, .4][depth]
        const bounds = this.bounds
        bounds.width = Math.max(1, Math.round(this.width*scale))
        bounds.height = Math.max(1, Math.round(this.height*scale))
        if (!apertureScissor(bounds, parent, item.mesh, item.targets[depth-1])) break
        if (!acceptsPortalArea(tier, depth, bounds.scissor.z*bounds.scissor.w/(scale*scale))) break
        const target = item.target(depth)
        target.setSize(bounds.width,bounds.height)
        target.scissorTest = true
        target.viewport.copy(bounds.scissor)
        target.scissor.copy(bounds.scissor)
        depth++
        if (distance(cam.position, entry) <= 0 || !visible(cam, item.mesh)) break
        parent = cam
      }
      this.gates[other].mesh.visible = false
      item.surface.uniforms.view.value = null
      for (let i = depth - 1; i >= 0; i--) {
        // Match the projection to the texture subrectangle so Three also culls
        // geometry outside the opening. Scissoring alone only saves fill rate.
        const target = item.targets[i], cam = this.cameras[i]
        const { x, y, z: w, w: h } = target.viewport
        cam.userData.portalViewport.set(x/target.width, y/target.height, w/target.width, h/target.height)
        this.matrix.set(
          target.width/w, 0, 0, (target.width-2*x-w)/w,
          0, target.height/h, 0, (target.height-2*y-h)/h,
          0, 0, 1, 0,
          0, 0, 0, 1,
        )
        cam.projectionMatrix.premultiply(this.matrix)
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
        r.setRenderTarget(target)
        if (i >= 1 && this.bakedShell.length) {
          for (const part of this.bakedShell) part.mesh.material = part.fast
          try {
            r.render(scene, cam)
          } finally {
            for (const part of this.bakedShell) part.mesh.material = part.original
          }
        } else {
          r.render(scene, cam)
        }
        item.surface.uniforms.view.value = item.targets[i].texture
        item.surface.uniforms.linked.value = true
      }
      this.gates[other].mesh.visible = true
    }
    r.setRenderTarget(null)
  }
}
