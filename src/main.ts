import { getActiveQualityTier, getQualityPixelRatio, getQualityPreference, QUALITY_CONFIGS, resetQualitySample, sampleQualityFrame, subscribeQuality } from './scene/quality'
import { buildGitHubIssueUrl, compressScreenshot, copyTextReliable, decodeBugReport, deleteBugReport, downloadScreenshot, encodeBugReport, fetchOpenReports, formatReportSummary, getRecentErrors, installErrorTracker, round, submitBugReport, type BugReportSnapshot, type ReportTrail, type TrailEvent, type TrailSample } from './ui/report'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { makeAtmosphere } from './scene/atmosphere'
import { Shots } from './scene/shots'
import R from '@dimforge/rapier3d-compat'
import './ui/style.css'
import './ui/menu.css'
import type { Chamber } from './levels/schema'
import { chambers, chamberShortcut, nextChamber } from './levels/registry'
import { LegendaryState, getLegendaryTimeLimit, legendaryEnabled, legendaryTime, recordLegendaryClear, setLegendaryEnabled } from './ui/legendary'
import { makeUI } from './ui/interface'
import { closeLeaderboard, isLeaderboardOpen } from './ui/leaderboard'
import { recordChamberClear, syncLeaderboard } from './ui/progress'
import { createTouchControls, isTouchCapable } from './ui/touch'
import { Synth } from './audio/synth'
import { ChamberPhysics, RUN_SPEED, SPRINT_SPEED, STEP } from './physics/chamber'
import { composerSamplesForTier, GateDisplay, targetSettings } from './portal/display'
import { type ColorKey, warpVelocity } from './portal/math'
import { buildRoom, cutawayWalls } from './scene/room'
import { buildChamberBiome } from './scene/biome-domes'
import { loadAssets } from './scene/assets'
import { floorReflection } from './scene/floor-reflection'
import { dropperFeed } from './scene/dropper-feed'
import { makeAvatar } from './scene/avatar'
import { makeGun } from './scene/gun'
import { box, metal, sharedSurface, texture } from './scene/materials'
import { inject as injectAnalytics } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'

installErrorTracker()
if (import.meta.env.PROD && typeof window !== 'undefined') {
  injectAnalytics()
  injectSpeedInsights()
}
const reportFromUrl = () => {
  const raw = new URL(location.href).searchParams.get('report')
  return raw ? decodeBugReport(raw) : null
}
const selectedLevel = () => {
  const params = new URL(location.href).searchParams
  const rep = reportFromUrl()
  const targetId = params.get('chamber') ?? rep?.ch
  return chambers.find((l) => l.id === targetId) ?? chambers[0]
}
const ready = R.init()
let renderer: T.WebGLRenderer | undefined
let touchMode = isTouchCapable()
async function start(level: Chamber, advanceToPlay = false, loaded?: Awaited<ReturnType<typeof loadAssets>>) {
  document.title = level.title + ' · Chamber ' + level.number + ' · FOLDLINE'
  const ui = makeUI(level)
  const newRun = () => legendaryEnabled() ? new LegendaryState(getLegendaryTimeLimit(level)) : undefined
  let legendary = newRun()
  ui.drawLegendary(legendary)
  ui.app.dataset.mode = 'menu'
  ui.app.dataset.touch = touchMode ? '1' : '0'
  ui.enter.disabled = true
  ui.app.querySelectorAll<HTMLButtonElement>('[data-chamber]').forEach((button) => (button.disabled = true))
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const r = (renderer ??= new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  }))
  const [assets] = await Promise.all([
    loaded ?? loadAssets(level, r),
    ready,
    document.fonts.load('700 16px "Barlow Condensed"'),
  ])
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(73, 1, 0.025, 80),
    iso = new T.OrthographicCamera()
  let quality = QUALITY_CONFIGS[getActiveQualityTier()]
  eye.layers.enable(2)
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFSoftShadowMap
  r.setPixelRatio(getQualityPixelRatio(devicePixelRatio, ui.viewport.clientWidth, ui.viewport.clientHeight))
  ui.viewport.append(r.domElement)
  r.localClippingEnabled = true
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.06
  const pmrem = new T.PMREMGenerator(r)
  const environment = (() => {
    if (assets.probe) {
      const target = pmrem.fromEquirectangular(assets.probe)
      assets.probe.dispose()
      return target
    }
    const studio = new RoomEnvironment()
    const target = pmrem.fromScene(studio, 0.04)
    studio.dispose()
    return target
  })()
  scene.environment = environment.texture
  scene.environmentIntensity = 0.68
  pmrem.dispose()
  const syncScene = buildRoom(scene, level, assets),
    spaceDome = buildChamberBiome(scene, level, scene),
    atmosphere = makeAtmosphere(scene, level, true, assets.cube),
    feed = dropperFeed(scene, level)
  // Temporarily apply biome glass while GateDisplay scans the scene so bakedShell never
  // captures exterior glass walls and reverts them to solid Basalt after nested portal renders.
  spaceDome?.setPlayMode(true)
  const gateDisplay = new GateDisplay(scene, r)
  spaceDome?.setPlayMode(false)
  const gun = makeGun(scene.environment, assets.gun, assets.samples),
    avatar = makeAvatar(scene, assets.avatar),
    shots = new Shots(scene),
    audio = new Synth(!!level.lasers?.length)
  let polish: ReturnType<typeof floorReflection> | undefined
  const rtBase = targetSettings(r)
  const composer = new EffectComposer(
    r,
    new T.WebGLRenderTarget(4, 4, {
      ...rtBase,
      samples: composerSamplesForTier(rtBase.samples, getActiveQualityTier()),
    }),
  )
  composer.addPass(new RenderPass(scene, eye))
  const weaponPass = new RenderPass(gun.scene, gun.camera)
  weaponPass.clear = false
  weaponPass.clearDepth = true
  composer.addPass(weaponPass)
  let bloom: UnrealBloomPass | undefined, sanitize: ShaderPass | undefined
  function configureBloom() {
    const enabled = quality.glow === 'bloom' && r.extensions.has('EXT_color_buffer_float')
    if (bloom && sanitize) {
      bloom.enabled = sanitize.enabled = enabled
      return
    }
    if (!enabled) return
    bloom = new UnrealBloomPass(new T.Vector2(1, 1), .24, .28, 1.08)
    sanitize = new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 v;
        void main(){
          vec4 c = texture2D(tDiffuse, v);
          if (any(isnan(c)) || any(isinf(c))) c = vec4(0.,0.,0.,1.);
          // A lower ceiling keeps tiny HDR emitters from blooming into hard-edged blobs.
          gl_FragColor = clamp(c, 0., 16.);
        }`,
    })
    composer.insertPass(sanitize,2)
    composer.insertPass(bloom,3)
  }
  // Grade the display-referred color in the output pass, avoiding another full-size HDR resolve.
  const film = new OutputPass()
  const burn = { value: 0 }
  const warpFlash = { value: 0 }
  const warpTint = { value: new T.Color(0x22b8ff) }
  const glowStep = { value: new T.Vector2() }
  film.material.uniforms.glowStep = glowStep
  film.material.uniforms.burn = burn
  film.material.uniforms.warpFlash = warpFlash
  film.material.uniforms.warpTint = warpTint
  film.material.fragmentShader = `
    #define main outputColor
    uniform highp vec2 glowStep;
    ${film.material.fragmentShader.replace('gl_FragColor = texture2D( tDiffuse, vUv );', `
      gl_FragColor = texture2D(tDiffuse,vUv);
      if(glowStep.x > 0.){
        for(int i=0;i<4;i++){
          vec2 dir = vec2((i==0 || i==2) ? -1. : 1., i<2 ? -1. : 1.);
          vec3 sampleColor = texture2D(tDiffuse,vUv+dir*glowStep).rgb;
          gl_FragColor.rgb += .035*clamp(sampleColor-1.15,0.,8.);
        }
      }`)}
    #undef main
    uniform float burn, warpFlash;
    uniform vec3 warpTint;
    void main(){
      outputColor();
      vec3 pixel=gl_FragColor.rgb;
      float luma=dot(pixel,vec3(.2126,.7152,.0722));
      float contrast=(luma-.46)*luma*(1.-luma)*.18;
      vec3 grade=pixel+contrast+vec3(.003,.008,.015)*(1.-smoothstep(.06,.53,luma));
      grade+=vec3(.014,.006,-.003)*smoothstep(.54,.94,luma);
      float radius=length(vUv-.5);
      float vignette=1.-.12*smoothstep(.16,1.,radius*1.4142);
      vec3 outCol = mix(grade*vignette,vec3(.72,.042,.018),burn*smoothstep(.12,.72,radius));
      outCol += warpTint * warpFlash * smoothstep(.24, .78, radius) * .52;
      gl_FragColor.rgb = outCol;
    }`
  composer.addPass(film)
  let stride = 0,
    bob = 0,
    dip = 0,
    dipVelocity = 0,
    landingPitch = 0,
    landingPitchVel = 0,
    fovBoost = 0,
    baseFov = 73,
    warpPulse = 0,
    previousOffset = 0,
    cameraOffset = 0,
    roll = 0,
    primedTarget = false,
    inFunnelNow = false,
    lastPortalShot: ColorKey = 'blue'
  const doorDirections = new Map<string, number>()
  const cutaway = scene.children.filter((m) => cutawayWalls.has(m.name))
  const assembly = new T.Group()
  scene.add(assembly)
  const [w, h, d] = level.room.max.map((v, i) => v - level.room.min[i])
  assembly.position.fromArray(level.room.min)
  for (const zone of level.hazards ?? [])
    if (zone.max[1] < level.room.min[1]) assembly.position.y = Math.min(assembly.position.y, zone.min[1])
  box(assembly, [w + 0.33, 0.35, d + 0.33], [w / 2, -0.32, d / 2], metal(0x545953))
  const contact = texture((c, size) => {
    c.shadowColor = 'rgba(40,46,41,.7)'
    c.shadowBlur = 19
    c.fillStyle = '#43483e'
    c.fillRect(size * 0.13, size * 0.13, size * 0.74, size * 0.74)
  })
  const shade = new T.Mesh(
    new T.PlaneGeometry(w * 1.34, d * 1.36),
    new T.MeshBasicMaterial({ map: contact, transparent: true, opacity: 0.44, depthWrite: false }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(w / 2, -0.51, d / 2)
  assembly.add(shade)
  const back = scene.background
  let sim = new ChamberPhysics(level),
    mode: 'menu' | 'play' | 'plan' | 'complete' = 'menu',
    hasPlayed = false,
    fromPlay = false
  let yaw = 0,
    pitch = 0,
    launchPitchOffset = 0,
    jump = false,
    acc = 0,
    prev = performance.now(),
    /** Play-mode time of the current attempt (ms): paused in menu/plan/report, restarted by reset(). */
    runMs = 0,
    feedbackUntil = 0,
    nextBurnAudio = 0
  const keys = new Set<string>(),
    look = new T.Vector3(),
    move = new T.Vector3()
  const msg = document.querySelector<HTMLElement>('#feedback')!,
    sight = document.querySelector('.sight')!
  function feedback(text: string) {
    msg.textContent = text
    feedbackUntil = performance.now() + 1150
  }
  function pose() {
    eye.rotation.order = 'YXZ'
    eye.rotation.set(T.MathUtils.clamp(pitch + launchPitchOffset + landingPitch, -Math.PI / 2, Math.PI / 2), yaw, roll)
    sim.eye(eye.position)
    eye.getWorldDirection(look)
  }
  function initialPose() {
    roll = launchPitchOffset = 0
    const v = new T.Vector3(...level.spawn.target).sub(sim.eye()).normalize()
    yaw = Math.atan2(-v.x, -v.z)
    pitch = Math.asin(v.y)
    pose()
  }
  let staticViewDirty = true,
    lastW = 0,
    lastH = 0
  const renderEye = new T.Vector3(), carried = new T.Vector3()
  let shadowDirty = true, lastShadow = -Infinity
  const primeVec = new T.Vector3()
  function checkInteractPrimed(): boolean {
    if (sim.held) return false
    const origin = sim.eye(renderEye)
    for (const c of sim.cubes) {
      const t = c.body.translation()
      primeVec.set(t.x - origin.x, t.y - origin.y, t.z - origin.z)
      const dist = primeVec.length()
      if (dist > 0.05 && dist <= 2.85 && primeVec.dot(look) / dist > 0.945) return true
    }
    for (const p of level.pedestals ?? []) {
      primeVec.set(p.center[0] - origin.x, p.center[1] + 0.65 - origin.y, p.center[2] - origin.z)
      const dist = primeVec.length()
      if (dist > 0.05 && dist <= 2.45 && primeVec.dot(look) / dist > 0.94) return true
    }
    return false
  }
  function drawPlayFrame(dt: number, now: number) {
    const alpha = acc / STEP
    const castersMoved = syncScene(sim, alpha, true)
    eye.position.copy(sim.previousEye).lerp(sim.eye(renderEye), alpha)
    eye.position.y += T.MathUtils.lerp(previousOffset, cameraOffset, alpha)
    const velocity = sim.player.linvel()
    const totalSpeed = Math.hypot(velocity.x, velocity.y, velocity.z)
    const horizSpeed = Math.hypot(velocity.x, velocity.z)
    const sprintFactor = sim.grounded ? T.MathUtils.smoothstep(horizSpeed, RUN_SPEED, SPRINT_SPEED) : 0
    const flingBoost = totalSpeed > 6.5 ? Math.min(9.5, (totalSpeed - 6.5) * 0.68) : 0
    warpPulse = T.MathUtils.damp(warpPulse, 0, 9.5, dt)
    warpFlash.value = warpPulse
    const targetFov = baseFov + T.MathUtils.damp(fovBoost, sprintFactor * 2.4 + flingBoost + warpPulse * 4.2, 10, dt)
    fovBoost = targetFov - baseFov
    if (Math.abs(eye.fov - targetFov) > 0.02) {
      eye.fov = targetFov
      eye.updateProjectionMatrix()
    }
    primedTarget = checkInteractPrimed()
    sight.classList.toggle('primed', primedTarget)
    avatar(eye.position, yaw, sim.eyeHeight, stride, bob, sim.grounded, pitch, sim.held, lastPortalShot, dt)
    atmosphere.update(dt, sim)
    spaceDome?.update(now * 0.001)
    // All recursive views share the same world-space light and shadow transforms.
    r.shadowMap.autoUpdate = false
    shadowDirty ||= castersMoved
    if (quality.shadowHz && shadowDirty && now-lastShadow >= 1000/quality.shadowHz-.5) {
      r.shadowMap.needsUpdate = true
      shadowDirty = false
      lastShadow = now
    }
    burn.value = sim.laserBurn ? (.15+.13*sim.laserBurn)*(.82+.18*Math.sin(now*.006)) : 0
    gun.update(
      eye,
      dt,
      stride,
      bob * RUN_SPEED,
      velocity.y, dip,
      sprintFactor,
      T.MathUtils.clamp((1.7 - sim.eyeHeight) / .55, 0, 1),
      sim.held,
      sim.heldCube
        ? sim.carryView(carried.copy(sim.heldCube.previous).lerp(sim.heldCube.body.translation(), alpha))
        : eye.position,
      sim.heldCube ? sim.heldCube.body.translation() : eye.position,
      primedTarget,
      inFunnelNow,
    )
    if (shots.visible) shots.update(dt, gun.muzzle(eye))
    feed?.update(r, eye, now)
    gateDisplay.render(r, scene, eye, sim.gates, now / 1000)
    if (quality.mirrorHz) polish?.render(r, eye, now, quality.mirrorHz, castersMoved)
    try {
      if (quality.glow === 'off') {
        r.setRenderTarget(null)
        r.render(scene, eye)
        r.autoClear = false
        try {
          r.clearDepth()
          r.render(gun.scene, gun.camera)
        } finally { r.autoClear = true }
      } else composer.render(dt)
    } finally {
      polish?.hide()
    }
  }
  function resize() {
    const width = Math.max(1, ui.viewport.clientWidth),
      height = Math.max(1, ui.viewport.clientHeight),
      aspect = width / height
    const changed = width !== lastW || height !== lastH
    lastW = width
    lastH = height
    staticViewDirty = true
    if (changed) {
      r.setPixelRatio(getQualityPixelRatio(devicePixelRatio, width, height))
      r.setSize(width, height, false)
      if (quality.glow === 'off') {
        composer.setPixelRatio(1)
        composer.setSize(1, 1)
      } else {
        composer.setPixelRatio(r.getPixelRatio())
        composer.setSize(width, height)
      }
      const size = r.getDrawingBufferSize(new T.Vector2())
      glowStep.value.set(quality.glow === 'compact' ? 3/size.x : 0, 3/size.y)
      bloom?.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2))
      polish?.resize(size.x, size.y)
      gateDisplay.resize(size.x, size.y)
    }
    eye.aspect = aspect
    baseFov = aspect < 1 ? Math.min(96, 73 + (1 - aspect) * 42) : 73
    eye.fov = baseFov + fovBoost
    eye.updateProjectionMatrix()
    const displayHeight = level.room.max[1] - assembly.position.y
    const target = new T.Vector3(w / 2, displayHeight * 0.41, d * 0.43).add(assembly.position)
    iso.position.copy(target).addScaledVector(new T.Vector3(-21, 17, 23), Math.max(1, w / 14, h / 6, d / 9))
    iso.up.set(0, 1, 0)
    iso.lookAt(target)
    const scale = Math.max(w / 14, displayHeight / 8.5, d / 9)
    const half = Math.max(7.15, 9.8 / aspect) * scale
    iso.left = -half * aspect
    iso.right = half * aspect
    iso.top = half
    iso.bottom = -half
    iso.near = 0.1
    iso.far = 100 * Math.max(1, scale)
    iso.updateProjectionMatrix()
    if (!document.hidden && mode === 'play') drawPlayFrame(0, performance.now())
  }
  function applyLook(dx: number, dy: number) {
    gun.turn(dx, dy)
    yaw -= dx * 0.0021
    pitch = T.MathUtils.clamp(pitch - dy * 0.0021, -1.53, 1.53)
    pose()
  }
  function firePortal(key: ColorKey) {
    if (transferring || mode !== 'play') return
    const held = sim.held
    const accepted = sim.shoot(key, look)
    if (held && !sim.held) {
      audio.play('drop')
      audio.ambience(true, false)
      touch.setHeld(false)
    }
    eye.updateMatrixWorld()
    const flight = shots.fire(gun.muzzle(eye), sim.shotPoint, sim.shotNormal, key, accepted)
    if (accepted) {
      lastPortalShot = key
      gun.fire(key === 'red')
      audio.play(key)
      logTrailEvent('shoot:' + key, sim.gates[key]!.panel.id)
      atmosphere.portal(sim.gates[key]!, key)
      gateDisplay.set(key, sim.gates[key], flight)
      sight.classList.add(key)
      touch.setActivePortals(!!sim.gates.blue, !!sim.gates.red)
    } else {
      gun.reject()
      audio.play('reject')
      feedback('Surface rejected')
    }
  }
  function toggleGrab() {
    if (transferring || mode !== 'play') return
    const held = sim.held
    if (sim.interact(look)) audio.play('pedestal')
    if (held !== sim.held) {
      audio.play(sim.held ? 'pickup' : 'drop')
      audio.ambience(true, sim.held)
      touch.setHeld(sim.held)
    }
  }
  const touch = createTouchControls(ui.touchLayer, {
    onLook(dx, dy) {
      if (transferring || mode !== 'play') return
      applyLook(dx, dy)
    },
    onFire: firePortal,
    onJump() {
      if (!transferring && mode === 'play') jump = true
    },
    onGrab: toggleGrab,
    onPlan() {
      if (!transferring && mode !== 'complete') openPlan()
    },
    onReset() {
      if (!transferring) reset()
    },
    onReport() {
      if (!transferring) openReport()
    },
    onMenu() {
      if (!transferring) view('menu')
    },
    onPrevRoom() {
      if (!transferring) void switchRoom(chamberShortcut(level, 'BracketLeft'))
    },
    onNextRoom() {
      if (!transferring) void switchRoom(chamberShortcut(level, 'BracketRight'))
    },
  })
  function enableTouchMode() {
    if (touchMode) return
    touchMode = true
    ui.app.dataset.touch = '1'
  }
  window.addEventListener('touchstart', enableTouchMode, { signal: listeners.signal, passive: true })
  function view(next: typeof mode) {
    r.shadowMap.needsUpdate = true // Cutaway walls change the shadow caster set.
    if (next === 'play' && mode !== next) gun.draw()
    if (next === 'play') resetQualitySample()
    if (legendary && next === 'play') prev = performance.now()
    mode = next
    ui.app.dataset.mode = mode
    audio.ambience(mode === 'play', sim.held)
    if (mode === 'play') audio.announce(level.id)
    keys.clear()
    touch.reset()
    jump = false
    acc = 0
    gateDisplay.visibility(sim.gates, mode === 'menu' ? cutawayWalls : null)
    if (mode !== 'play') shots.update(1)
    atmosphere.show(mode === 'play')
    spaceDome?.setPlayMode(mode === 'play')
    assembly.visible = mode === 'menu'
    cutaway.forEach((m) => (m.visible = mode !== 'menu'))
    scene.background = mode === 'menu' ? null : back
    if (mode === 'plan') ui.drawPlan(sim)
    if (mode === 'menu' && hasPlayed) ui.enter.innerHTML = 'Resume chamber <span>↗</span>'
    resize()
  }
  async function enter() {
    audio.unlock()
    if (touchMode || typeof ui.app.requestPointerLock !== 'function') {
      hasPlayed = true
      view('play')
      return
    }
    try {
      await ui.app.requestPointerLock()
    } catch {
      if (isTouchCapable()) {
        enableTouchMode()
        hasPlayed = true
        view('play')
      } else {
        view('menu')
        ui.enter.textContent = 'Click to enter chamber ↗'
      }
    }
  }
  function openPlan() {
    fromPlay = mode === 'play'
    view('plan')
    if (document.pointerLockElement) document.exitPointerLock()
  }
  function closePlan() {
    if (fromPlay) void enter()
    else view('menu')
  }
  ui.legendaryToggle.onclick = () => {
    if (transferring) return
    setLegendaryEnabled(!legendary)
    reset()
  }
  function reset() {
    ui.app.querySelector<HTMLElement>('.legendary-result')!.hidden = true
    legendary = newRun()
    ui.drawLegendary(legendary)
    r.shadowMap.needsUpdate = true
    staticViewDirty = true
    sim.world.free()
    sim = new ChamberPhysics(level)
    stride = bob = dip = dipVelocity = cameraOffset = previousOffset = roll = 0
    runMs = 0
    gun.draw()
    atmosphere.reset()
    shots.update(1)
    doorDirections.clear()
    initialPose()
    for (const k of ['blue', 'red'] as const) gateDisplay.set(k, null)
    sight.className = 'sight'
    msg.textContent = ''
    audio.ambience(mode === 'play', sim.held)
    keys.clear()
    touch.reset()
    touch.setHeld(false)
    touch.setActivePortals(false, false)
    jump = false
    acc = 0
    syncScene(sim)
    if (mode === 'complete') void enter()
    else if (mode === 'plan') ui.drawPlan(sim)
  }
  const next = nextChamber(level)
  let transferring = false
  async function switchRoom(destination: Chamber | undefined, push = true, result?: string) {
    if (!destination || destination === level || transferring) return
    transferring = true
    const fromURL = location.href
    keys.clear()
    const banner = document.createElement('div')
    banner.className = 'transit'
    banner.setAttribute('role', 'status')
    const heading = document.createElement('small')
    heading.textContent = result ?? 'FOLDLINE  /  CHAMBERLOCK TRANSIT'
    const route = document.createElement('strong')
    route.textContent =
      'CHAMBER ' + level.number + ' → ' + destination.number + ' · ' + destination.title.toUpperCase()
    banner.append(heading, route)
    document.body.append(banner)
    feedback('TRANSFERRING TO CHAMBER ' + destination.number)
    audio.play('transit')
    try {
      const [assets] = await Promise.all([
        loadAssets(destination, r),
        new Promise((resolve) => setTimeout(resolve, 580)),
      ])
      if (listeners.signal.aborted) {
        banner.remove()
        return
      }
      if (location.href !== fromURL) {
        banner.remove()
        transferring = false
        await switchRoom(selectedLevel(), false)
        return
      }
      const play = mode === 'play' || document.pointerLockElement === ui.app
      dispose()
      if (push) {
        const url = new URL(location.href)
        url.searchParams.set('chamber', destination.id)
        history.pushState(null, '', url)
      }
      await start(destination, play, assets)
      banner.classList.add('arrived')
      setTimeout(() => banner.remove(), 320)
    } catch (error) {
      banner.remove()
      transferring = false
      showError(error)
    }
  }
  ui.app.querySelectorAll<HTMLButtonElement>('[data-chamber]').forEach((button) => {
    button.disabled = false
    button.onclick = () => {
      void switchRoom(chambers.find((c) => c.id === button.dataset.chamber))
    }
  })
  document.querySelector<HTMLButtonElement>('#first-room')!.onclick = () => void switchRoom(chambers[0])
  ui.enter.onclick = enter
  ui.enter.disabled = false
  document.querySelector<HTMLButtonElement>('#plan')!.onclick = openPlan
  ui.close.onclick = closePlan
  document.querySelector<HTMLButtonElement>('#replay')!.onclick = reset
  const reportModal = ui.app.querySelector<HTMLElement>('#report-modal')!
  const reportBadge = ui.app.querySelector<HTMLElement>('#report-badge')!
  const reportThumb = ui.app.querySelector<HTMLImageElement>('#report-thumb')!
  const reportSummary = ui.app.querySelector<HTMLElement>('#report-summary')!
  const reportNote = ui.app.querySelector<HTMLInputElement>('#report-note')!
  const reportCode = ui.app.querySelector<HTMLTextAreaElement>('#report-code')!
  const reportSubmit = ui.app.querySelector<HTMLButtonElement>('#report-submit')!
  const reportCopy = ui.app.querySelector<HTMLButtonElement>('#report-copy')!
  const reportClose = ui.app.querySelector<HTMLButtonElement>('#report-close')!
  const reportX = ui.app.querySelector<HTMLButtonElement>('#report-x')!
  const reportStatus = ui.app.querySelector<HTMLElement>('#report-status')!
  const reportQueue = ui.app.querySelector<HTMLElement>('#report-queue')!
  const reportList = ui.app.querySelector<HTMLUListElement>('#report-list')!
  let reportOpen = false
  let reportFromPlay = false
  let activeSnapshot: BugReportSnapshot | null = null
  let activeScreenshot: string | null = null
  let avgFps = 60
  const trailSamples: TrailSample[] = []
  const trailEvents: TrailEvent[] = []
  let nextTrailAt = 0

  function logTrailEvent(kind: string, detail?: string) {
    trailEvents.push({ t: round(performance.now() / 1000, 2), kind, ...(detail ? { detail } : {}) })
    if (trailEvents.length > 14) trailEvents.shift()
  }

  function recordTrailSample(now: number) {
    if (now < nextTrailAt) return
    nextTrailAt = now + 200
    const p = sim.player.translation()
    const v = sim.player.linvel()
    trailSamples.push({
      t: round(now / 1000, 2),
      pos: [round(p.x, 2), round(p.y, 2), round(p.z, 2)],
      vel: [round(v.x, 2), round(v.y, 2), round(v.z, 2)],
      look: [round(yaw, 2), round(pitch, 2)],
      grounded: sim.grounded,
    })
    if (trailSamples.length > 25) trailSamples.shift()
  }

  function captureReport(): BugReportSnapshot {
    const p = sim.player.translation()
    const v = sim.player.linvel()
    const portalOf = (k: ColorKey) => {
      const g = sim.gates[k]
      return g
        ? {
            panel: g.panel.id,
            wall: g.panel.wall,
            pos: [round(g.center.x), round(g.center.y), round(g.center.z)] as [number, number, number],
          }
        : null
    }
    const on: string[] = []
    for (const [id, active] of sim.buttons) if (active) on.push(id)
    const doors: Record<string, number> = {}
    for (const [id, open] of sim.doors) if (open > 0.001) doors[id] = round(open, 2)
    return {
      v: 1,
      ch: level.id,
      num: level.number,
      mode,
      pos: [round(p.x), round(p.y), round(p.z)],
      vel: [round(v.x, 2), round(v.y, 2), round(v.z, 2)],
      look: [round(yaw), round(pitch), round(roll)],
      flags: {
        grounded: sim.grounded,
        crouch: sim.eyeHeight < 1.65,
        held: sim.heldCube?.spec.id ?? null,
        burn: round(sim.laserBurn, 2),
      },
      portals: { blue: portalOf('blue'), red: portalOf('red') },
      cubes: sim.cubes.map((c) => {
        const t = c.body.translation()
        return {
          id: c.spec.id,
          kind: c.spec.kind ?? 'standard',
          pos: [round(t.x), round(t.y), round(t.z)] as [number, number, number],
        }
      }),
      circuits: { on, doors },
      gfx: {
        pref: getQualityPreference(),
        tier: getActiveQualityTier(),
        dpr: round(r.getPixelRatio(), 2),
        w: lastW || ui.viewport.clientWidth,
        h: lastH || ui.viewport.clientHeight,
        touch: touchMode,
        fps: Math.round(avgFps),
      },
      errs: getRecentErrors(),
    }
  }

  function refreshReportCode() {
    if (!activeSnapshot) return
    activeSnapshot.note = reportNote.value
    reportCode.value = encodeBugReport(activeSnapshot)
  }

  let localReportApi: boolean | null = null

  async function refreshOpenQueue() {
    const data = await fetchOpenReports()
    localReportApi = !!data
    if (!data) {
      reportBadge.hidden = true
      reportQueue.hidden = true
      if (reportOpen && !reportSubmit.disabled) reportSubmit.textContent = 'Report on GitHub'
      return
    }
    reportBadge.hidden = data.openCount === 0
    reportBadge.textContent = `${data.openCount} OPEN`
    reportQueue.hidden = data.reports.length === 0
    reportList.innerHTML = ''
    for (const item of data.reports.slice(0, 6)) {
      const li = document.createElement('li')
      const span = document.createElement('span')
      const b = document.createElement('b')
      b.textContent = item.id
      span.append(b, document.createTextNode(item.note ? `${item.chamber} · ${item.note}` : item.summary))
      const del = document.createElement('button')
      del.type = 'button'
      del.textContent = 'Remove'
      del.onclick = async () => {
        await deleteBugReport(item.id)
        void refreshOpenQueue()
      }
      li.append(span, del)
      reportList.append(li)
    }
  }

  function captureLiveScreenshot(): string | null {
    try {
      if (mode === 'play') drawPlayFrame(0, performance.now())
      else if (mode === 'menu' || mode === 'complete') r.render(scene, mode === 'menu' ? iso : eye)
      return compressScreenshot(r.domElement)
    } catch {
      return null
    }
  }

  function openReport() {
    if (reportOpen) return
    activeScreenshot = captureLiveScreenshot()
    activeSnapshot = captureReport()
    reportFromPlay = mode === 'play'
    reportOpen = true
    keys.clear()
    touch.reset()
    reportNote.value = ''
    reportSummary.textContent = formatReportSummary(activeSnapshot)
    if (activeScreenshot) {
      reportThumb.src = activeScreenshot
      reportThumb.hidden = false
    } else {
      reportThumb.hidden = true
    }
    refreshReportCode()
    reportSubmit.disabled = false
    reportSubmit.textContent = localReportApi === false ? 'Report on GitHub' : 'Send report'
    reportCopy.textContent = 'Copy code'
    reportStatus.hidden = true
    reportStatus.className = 'report-status'
    reportModal.hidden = false
    void refreshOpenQueue()
    if (document.pointerLockElement) document.exitPointerLock()
    setTimeout(() => reportNote.focus(), 20)
  }

  function closeReport() {
    if (!reportOpen) return
    reportOpen = false
    reportModal.hidden = true
    if (reportFromPlay) void enter()
  }

  async function sendCurrentReport() {
    if (!activeSnapshot || reportSubmit.disabled) return
    refreshReportCode()
    const snapshot = activeSnapshot
    const screenshot = activeScreenshot

    const openGitHubFallback = () => {
      localReportApi = false
      const issueUrl = buildGitHubIssueUrl(snapshot, window.location.href)
      void copyTextReliable(reportCode.value, reportCode)
      window.open(issueUrl, '_blank', 'noopener,noreferrer')
      reportStatus.className = 'report-status'
      reportStatus.textContent = ''
      reportStatus.append(document.createTextNode('GitHub Issue opened (replay code copied) — '))
      const issueLink = document.createElement('a')
      issueLink.href = issueUrl
      issueLink.target = '_blank'
      issueLink.rel = 'noopener noreferrer'
      issueLink.textContent = 'Open GitHub Issue'
      reportStatus.append(issueLink)
      if (screenshot) {
        reportStatus.append(document.createTextNode(' · '))
        const shotLink = document.createElement('a')
        shotLink.href = '#'
        shotLink.textContent = 'Download screenshot'
        shotLink.onclick = (e) => {
          e.preventDefault()
          downloadScreenshot(screenshot, snapshot.num)
        }
        reportStatus.append(shotLink)
      }
      reportStatus.hidden = false
      reportSubmit.disabled = false
      reportSubmit.textContent = 'Report on GitHub'
    }

    if (localReportApi === false) {
      openGitHubFallback()
      return
    }

    reportSubmit.disabled = true
    reportSubmit.textContent = 'Sending…'
    const trail: ReportTrail = { samples: [...trailSamples], events: [...trailEvents] }
    const res = await submitBugReport(snapshot, screenshot, trail)
    if (res.ok) {
      localReportApi = true
      reportStatus.className = 'report-status'
      // R-xxx ids come from the local dev queue; production (Vercel) reports are V-… and seen by players.
      reportStatus.textContent = res.id.startsWith('R-')
        ? `✓ Saved as ${res.id} (${res.openCount} open in queue) — come back to chat anytime and ask me to check your reports!`
        : `✓ Report ${res.id} sent — thanks! The Foldline team will take a look.`
      reportStatus.hidden = false
      reportSubmit.textContent = `✓ Saved ${res.id}`
      void refreshOpenQueue()
      setTimeout(() => {
        if (reportOpen) closeReport()
      }, 900)
    } else {
      openGitHubFallback()
    }
  }

  reportNote.addEventListener('input', refreshReportCode, options)
  reportNote.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void sendCurrentReport()
    }
  }, options)
  reportSubmit.onclick = () => void sendCurrentReport()
  reportCopy.onclick = async () => {
    refreshReportCode()
    const ok = await copyTextReliable(reportCode.value, reportCode)
    reportCopy.textContent = ok ? '✓ Copied' : 'Selected'
  }
  reportCode.onclick = () => reportCode.select()
  reportClose.onclick = closeReport
  reportX.onclick = closeReport
  reportModal.addEventListener('mousedown', (e) => e.stopPropagation(), options)
  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) closeReport()
  }, options)

  document.addEventListener(
    'pointerlockchange',
    () => {
      if ([r.domElement, ui.app].some((el) => el === document.pointerLockElement)) {
        hasPlayed = true
        view('play')
      } else if (mode === 'play' && !reportOpen) view('menu')
    },
    options,
  )
  document.addEventListener(
    'mousemove',
    (e) => {
      if (
        transferring ||
        reportOpen ||
        mode !== 'play' ||
        (touchMode && document.pointerLockElement !== ui.app) ||
        Math.abs(e.movementX) > 240 ||
        Math.abs(e.movementY) > 240
      )
        return
      applyLook(e.movementX, e.movementY)
    },
    options,
  )
  document.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  ui.app.addEventListener(
    'mousedown',
    (e) => {
      if (
        transferring ||
        reportOpen ||
        mode !== 'play' ||
        (touchMode && document.pointerLockElement !== ui.app) ||
        (e.button !== 0 && e.button !== 2)
      )
        return
      firePortal(e.button === 0 ? 'blue' : 'red')
    },
    options,
  )
  document.addEventListener(
    'keydown',
    (e) => {
      if (transferring) return
      if (isLeaderboardOpen()) {
        if (e.code === 'Escape') {
          e.preventDefault()
          closeLeaderboard()
        }
        return
      }
      if (reportOpen) {
        if (e.code === 'Escape') {
          e.preventDefault()
          closeReport()
        }
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.code === 'KeyB' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        openReport()
        return
      }
      const destination = chamberShortcut(level,e.code)
      if (destination) {
        e.preventDefault()
        if (!e.repeat) void switchRoom(destination)
        return
      }
      if (e.code === 'Tab' && mode !== 'complete') {
        e.preventDefault()
        if (!e.repeat) {
          if (mode === 'plan') closePlan()
          else openPlan()
        }
        return
      }
      if (e.code === 'KeyR' && !e.repeat) {
        reset()
        return
      }
      if (mode !== 'play') return
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) jump = true
      }
      if (e.code === 'KeyE' && !e.repeat) {
        toggleGrab()
      }
      if (e.code === 'KeyX' && !e.repeat) {
        if (sim.gates.blue || sim.gates.red) {
          const wasHolding = sim.held
          sim.clearPortals()
          if (wasHolding && !sim.held) {
            audio.ambience(true, false)
            touch.setHeld(false)
          }
          sight.classList.remove('blue', 'red')
          touch.setActivePortals(false, false)
          gateDisplay.visibility(sim.gates, null)
          shots.update(1)
          feedback('PORTALS CLEARED')
        }
      }
      keys.add(e.code)
    },
    options,
  )
  document.addEventListener('keyup', (e) => keys.delete(e.code), options)
  window.addEventListener(
    'blur',
    () => {
      keys.clear()
      touch.reset()
    },
    options,
  )
  const sunlight = scene.children.find((node): node is T.DirectionalLight => node instanceof T.DirectionalLight)!
  const bakedCasters: T.Mesh[] = []
  scene.traverse(node => {
    if (node instanceof T.Mesh && node.castShadow && node.material.lightMap) bakedCasters.push(node)
  })
  function configureQuality() {
    // Medium spends the live map on moving fixtures and props. Static receivers
    // already carry the room's baked shadows.
    for (const mesh of bakedCasters) mesh.castShadow = quality.directional
    assets.setDirectional(quality.directional)
    atmosphere.detail(quality.shafts)
    sunlight.castShadow = quality.shadowHz > 0
    const shadowType = quality.directional ? T.PCFSoftShadowMap : T.PCFShadowMap
    if (r.shadowMap.type !== shadowType) r.shadowMap.type = shadowType
    if (sunlight.shadow.mapSize.x !== quality.shadowSize) {
      sunlight.shadow.mapSize.setScalar(quality.shadowSize)
      sunlight.shadow.map?.dispose()
      sunlight.shadow.map = null
    }
    r.shadowMap.needsUpdate = true
    r.setPixelRatio(getQualityPixelRatio(devicePixelRatio, ui.viewport.clientWidth, ui.viewport.clientHeight))
    const targetSamples = composerSamplesForTier(rtBase.samples, getActiveQualityTier())
    if (composer.renderTarget1.samples !== targetSamples) {
      composer.renderTarget1.dispose()
      composer.renderTarget2.dispose()
      composer.renderTarget1.samples = targetSamples
      composer.renderTarget2.samples = targetSamples
    }
    if (quality.glow === 'off') {
      composer.setPixelRatio(1)
      composer.setSize(1, 1)
    } else {
      composer.setPixelRatio(r.getPixelRatio())
      if (lastW > 0 && lastH > 0) composer.setSize(lastW, lastH)
    }
    configureBloom()
  }
  configureQuality()
  const unsubscribe = subscribeQuality(tier => {
    const nextRatio = getQualityPixelRatio(devicePixelRatio, ui.viewport.clientWidth, ui.viewport.clientHeight)
    if (quality === QUALITY_CONFIGS[tier] && Math.abs(r.getPixelRatio() - nextRatio) < 1e-4) return
    quality = QUALITY_CONFIGS[tier]
    configureQuality()
    if (quality.mirrorHz && !polish) {
      polish = floorReflection(scene, level)
      polish.warm(r,eye)
      if (mode === 'play') spaceDome?.setPlayMode(true)
    }
    lastW = 0
    resize()
  })
  initialPose()
  const initialReport = reportFromUrl()
  if (initialReport && initialReport.ch === level.id) {
    sim.player.setTranslation({ x: initialReport.pos[0], y: initialReport.pos[1], z: initialReport.pos[2] }, true)
    sim.player.setLinvel({ x: initialReport.vel[0], y: initialReport.vel[1], z: initialReport.vel[2] }, true)
    yaw = initialReport.look[0]
    pitch = initialReport.look[1]
    roll = initialReport.look[2]
    for (const savedCube of initialReport.cubes) {
      const targetCube = sim.cubes.find((c) => c.spec.id === savedCube.id)
      if (targetCube) {
        targetCube.body.setTranslation({ x: savedCube.pos[0], y: savedCube.pos[1], z: savedCube.pos[2] }, true)
        targetCube.previous.set(savedCube.pos[0], savedCube.pos[1], savedCube.pos[2])
      }
    }
    for (const k of ['blue', 'red'] as const) {
      const gp = initialReport.portals[k]
      const panel = gp && level.panels.find((p) => p.id === gp.panel)
      if (gp && panel) {
        sim.gates[k] = { panel, center: new T.Vector3(...gp.pos) }
        gateDisplay.set(k, sim.gates[k])
        sight.classList.add(k)
      }
    }
    sim.previousEye.copy(sim.eye())
    pose()
    syncScene(sim, 1)
  }
  function uncullAll(...roots: T.Object3D[]) {
    const nodes: T.Object3D[] = []
    for (const root of roots) root.traverse(node => {
      if (node.frustumCulled && 'geometry' in node) {
        nodes.push(node)
        node.frustumCulled = false
      }
    })
    return nodes
  }
  // Pre-compile play-mode shaders & composer passes so entering play never flashes a blank/black frame.
  atmosphere.show(true)
  spaceDome?.setPlayMode(true)
  r.setRenderTarget(composer.readBuffer)
  r.compile(scene, eye)
  r.compile(gun.scene, gun.camera)
  gateDisplay.warm(r, scene, eye)
  if (quality.mirrorHz) {
    polish = floorReflection(scene, level)
    polish.warm(r,eye)
  }
  r.setRenderTarget(null)
  // Exercise the reflection blur, shadow depth and post-processing passes during load.
  // Rendering the composer offscreen keeps the play camera out of the menu cutaway.
  // Nothing is culled in this frame, so every vertex buffer (and clipped prop program) is
  // uploaded now instead of on the first look-around or gun raise, where uploads cost 40-90 ms frames.
  const unculled = uncullAll(scene, gun.scene)
  if (quality.glow === 'off') {
    // Both framebuffer transforms are used on Low: recursive views are linear,
    // while the main camera and viewmodel write directly to the sRGB canvas.
    r.setRenderTarget(composer.readBuffer)
    r.render(scene,eye)
    r.setRenderTarget(null)
    r.compile(scene,eye)
    r.compile(gun.scene,gun.camera)
  }
  composer.renderToScreen = false
  drawPlayFrame(0, performance.now())
  composer.renderToScreen = true
  for (const node of unculled) node.frustumCulled = true
  // Exterior biome GLBs (Ch 04, Ch 07) stream in after the warm-up above. Prepare them in the
  // background with the play-mode fog, lights and target, or the first glance at them stalls on
  // shader linking and texture uploads.
  if (spaceDome?.loaded) void spaceDome.loaded.then(() => {
    if (listeners.signal.aborted) return
    const playing = mode === 'play', previous = r.getRenderTarget()
    if (!playing) {
      atmosphere.show(true)
      spaceDome.setPlayMode(true)
    }
    try {
      scene.traverse(node => {
        if (!(node instanceof T.Mesh)) return
        for (const material of [node.material].flat())
          for (const value of Object.values(material)) if (value instanceof T.Texture) r.initTexture(value)
      })
      r.setRenderTarget(composer.readBuffer)
      const linking = [r.compileAsync(scene, eye)]
      if (quality.glow === 'off') {
        r.setRenderTarget(null)
        linking.push(r.compileAsync(scene, eye))
      }
      return Promise.all(linking)
    } finally {
      r.setRenderTarget(previous)
      if (!playing) {
        atmosphere.show(false)
        spaceDome.setPlayMode(false)
      }
    }
  }).then(() => {
    if (listeners.signal.aborted) return
    // With the programs linked, one unculled 1x1 draw uploads the streamed vertex buffers.
    const playing = mode === 'play', previous = r.getRenderTarget()
    const upload = new T.WebGLRenderTarget(1, 1, { type: rtBase.type })
    const { autoUpdate, needsUpdate } = r.shadowMap
    const unculled = uncullAll(scene)
    if (!playing) {
      atmosphere.show(true)
      spaceDome.setPlayMode(true)
    }
    try {
      r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false
      r.setRenderTarget(upload)
      r.render(scene, eye)
    } finally {
      for (const node of unculled) node.frustumCulled = true
      r.shadowMap.autoUpdate = autoUpdate
      r.shadowMap.needsUpdate = needsUpdate
      r.setRenderTarget(previous)
      upload.dispose()
      if (!playing) {
        atmosphere.show(false)
        spaceDome.setPlayMode(false)
      }
    }
  }).catch(err => console.warn('Biome warm-up skipped:', err))
  if (advanceToPlay && (touchMode || document.pointerLockElement === ui.app)) {
    audio.unlock()
    hasPlayed = true
    view('play')
  } else view('menu')
  syncScene(sim)
  const observer = new ResizeObserver(resize)
  observer.observe(ui.viewport)
  let animationFrame: number
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) location.reload()
    },
    options,
  )
  window.addEventListener('popstate', () => void switchRoom(selectedLevel(), false), options)
  document.addEventListener('visibilitychange', () => {
    if (legendary && !document.hidden) prev = performance.now()
  }, options)
  window.addEventListener('pagehide', dispose, options)
  function dispose() {
    if (listeners.signal.aborted) return
    unsubscribe()
    assets.disposeDirection()
    listeners.abort()
    touch.dispose()
    cancelAnimationFrame(animationFrame)
    observer.disconnect()
    sim.world.free()
    audio.dispose()
    atmosphere.dispose()
    spaceDome?.dispose()
    gateDisplay.dispose()
    feed?.dispose()
    polish?.dispose()
    for (const pass of composer.passes) pass.dispose()
    for (const root of [scene, gun.scene])
      root.traverse((node) => {
        if (node instanceof T.Light && 'shadow' in node) (node.shadow as T.LightShadow)?.dispose()
        if (!(node instanceof T.Mesh)) return
        node.geometry.dispose()
        for (const material of [node.material].flat()) {
          for (const value of Object.values(material)) if (value instanceof T.Texture && !sharedSurface(value)) value.dispose()
          material.dispose()
        }
      })
    environment.dispose()
    composer.dispose()
    r.renderLists.dispose()
  }
  const audioDirection = new T.Vector3(), audioRight = new T.Vector3()

  const pressed = new Map<string, boolean>(), previousDoor = new Map<string, number>()
  function pan(at: T.Vector3) {
    audioDirection.subVectors(at,sim.eye(renderEye)).normalize()
    audioRight.set(1,0,0).applyQuaternion(eye.quaternion)
    return T.MathUtils.clamp(audioDirection.dot(audioRight),-1,1)
  }
  function render(now: number) {
    const elapsed = now - prev
    const dt = Math.min(elapsed / 1000, 0.06)
    prev = now
    if (document.hidden) {
      animationFrame = requestAnimationFrame(render)
      return
    }
    if (mode === 'play' && !transferring && !reportOpen) {
      if (elapsed > 0 && elapsed < 250) avgFps = avgFps * 0.9 + (1000 / elapsed) * 0.1
      recordTrailSample(now)
      sampleQualityFrame(elapsed)
      runMs += Math.min(Math.max(0, elapsed), 250)
      acc += dt
      if (legendary?.step(0, { mode }, Math.max(0, elapsed / 1000)) === 'timeout') {
        reset()
        feedback('TIME EXPIRED — LEGENDARY RUN RESET')
      }
      while (acc >= STEP) {
        let f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + touch.state.forward
        let s = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touch.state.strafe
        const mag = Math.hypot(f, s)
        if (mag > 1) {
          f /= mag
          s /= mag
        }
        const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.state.sprint
        move
          .set(s * Math.cos(yaw) - f * Math.sin(yaw), 0, -s * Math.sin(yaw) - f * Math.cos(yaw))
          .multiplyScalar(sprinting ? SPRINT_SPEED : RUN_SPEED)
        for (const [id,value] of sim.buttons) pressed.set(id,value)
        for (const [id,value] of sim.doors) previousDoor.set(id,value)
        const held = sim.held,
          warped = sim.step({
            move,
            look,
            jump: jump || keys.has('Space') || touch.state.jumpHeld,
            crouch: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC') || touch.state.crouch,
          })
        jump = false
        acc -= STEP
        if (legendary?.step(STEP, {
          mode, laserBurn: sim.laserBurn, playerFizzled: sim.playerFizzled, playerReset: sim.playerReset,
          landingSpeed: sim.landingSpeed, cushionedLanding: sim.cushionedLanding,
        }, 0)) {
          reset()
          feedback('CRITICAL DAMAGE — LEGENDARY RUN RESET')
          break
        }
        if (sim.laserFatality) {
          reset()
          feedback('THERMAL BEAM FATALITY — CHAMBER RESET')
          break
        }
        if (warped) {
          const v = sim.alignedLaunch ? new T.Vector3().copy(sim.player.linvel()).normalize() : warpVelocity(look, warped)
          const right = warpVelocity(new T.Vector3(1, 0, 0).applyQuaternion(eye.quaternion), warped)
          if (Math.abs(v.y) <= 0.99) yaw = Math.atan2(-v.x, -v.z)
          else if (Math.hypot(right.x, right.z) > 0.01) yaw = Math.atan2(-right.z, right.x)
          const exitPitch = Math.asin(T.MathUtils.clamp(v.y, -1, 1))
          launchPitchOffset = sim.alignedLaunch ? T.MathUtils.clamp(pitch - exitPitch, -.35, .35) : 0
          pitch = exitPitch
          const basis = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
          const localRight = right.applyQuaternion(basis.invert())
          roll = sim.alignedLaunch ? 0 : Math.atan2(localRight.y, localRight.x)
          warpPulse = 1
          warpTint.value.setHex(lastPortalShot === 'red' ? 0xff7028 : 0x28c6ff)
          logTrailEvent('warp')
          audio.play('warp', 1, 0.55)
        } else {
          const v = sim.player.linvel()
          launchPitchOffset = T.MathUtils.damp(launchPitchOffset, 0, 14, STEP)
          const sideSpeed = v.x * Math.cos(yaw) - v.z * Math.sin(yaw)
          inFunnelNow = !!sim.funnels.at(renderEye.copy(sim.player.translation()))
          const funnelSway = inFunnelNow ? Math.sin(now * 0.0014) * T.MathUtils.degToRad(1.1) : 0
          const lean = T.MathUtils.clamp(sideSpeed / RUN_SPEED, -1, 1) * T.MathUtils.degToRad(0.45) + funnelSway
          roll = T.MathUtils.damp(roll, lean, 12, STEP)
        }
        if (sim.playerReset) {
          gun.draw()
          initialPose()
          feedback('Returned to spawn')
        }
        pose()
        for (const at of sim.launches) {
          atmosphere.launch(at)
          audio.play('catapult', 1, pan(at))
        }
        if (level.funnels?.length) {
          const segment = sim.funnels.segments[0]
          audio.funnel(segment ? pan(segment.start) : 0, segment ? sim.eye(renderEye).distanceTo(segment.start) : Infinity, segment?.reversed)
        }
        if (level.bridges?.length) {
          const origin = sim.bridges.segments[0]?.start
          audio.bridge(origin ? pan(origin) : 0, origin ? sim.eye(renderEye).distanceTo(origin) : Infinity)
        }
        const velocity = sim.player.linvel(),
          speed = Math.hypot(velocity.x, velocity.z)
        previousOffset = cameraOffset
        if (sim.grounded) {
          const next = stride + (speed * STEP * Math.PI) / 1.5
          if (Math.floor(next / Math.PI) !== Math.floor(stride / Math.PI))
            audio.play('step', Math.min(0.75, speed * 0.15), Math.sin(next / 2) * 0.14)
          stride = next
        }
        bob = T.MathUtils.damp(bob, sim.grounded ? Math.min(1, speed / RUN_SPEED) : 0, 15, STEP)
        if (sim.landingSpeed > 2) {
          audio.play('land', Math.min(1.5, sim.landingSpeed * 0.12))
          gun.land(sim.landingSpeed)
          dipVelocity -= Math.min(1.2, sim.landingSpeed * 0.12)
          if (sim.landingSpeed > 3.4) landingPitchVel -= Math.min(0.65, (sim.landingSpeed - 3.4) * 0.055)
        }
        dipVelocity += (-120 * dip - 22 * dipVelocity) * STEP
        dip += dipVelocity * STEP
        landingPitchVel += (-140 * landingPitch - 24 * landingPitchVel) * STEP
        landingPitch += landingPitchVel * STEP
        cameraOffset = Math.sin(stride * 2) * bob * 0.009 + dip
        if (sim.impactSpeed > 1.15)
          audio.play('impact', Math.min(1.25, sim.impactSpeed * 0.18), pan(sim.impactPoint))
        for (const pedestal of sim.pedestalTicks) audio.play('tick', 1, pan(new T.Vector3(...pedestal.center)))
        for (const relay of level.relays ?? [])
          if (sim.buttons.get(relay.id) && !pressed.get(relay.id))
            audio.play('relay', 1, pan(new T.Vector3(...relay.center)))
        for (const socket of level.receptacles ?? [])
          if (sim.buttons.get(socket.id) && !pressed.get(socket.id))
            audio.play('lock', 1, pan(new T.Vector3(...socket.center)))
        for (const b of level.buttons)
          if (sim.buttons.get(b.id) !== pressed.get(b.id))
            audio.play(sim.buttons.get(b.id) ? 'press' : 'release', 1, pan(new T.Vector3(...b.center)))
        for (const d of level.doors) {
          const direction = Math.sign(sim.doors.get(d.id)! - previousDoor.get(d.id)!)
          if (direction && direction !== doorDirections.get(d.id))
            audio.play('door', 1, pan(new T.Vector3(...d.center)))
          doorDirections.set(d.id, direction)
        }
        for (const impact of sim.splashes) {
          atmosphere.splash(impact)
          audio.play('splash', 1, pan(impact.center))
        }
        for (const at of sim.fizzles) {
          const splashed = sim.splashes.some((impact) => impact.center === at)
          if (splashed) {
            const dropper = level.cubes.find((c) => c.dropper)?.dropper
            audio.play('dropper', 0.9, dropper ? pan(new T.Vector3(...dropper)) : 0)
          } else {
            audio.play('fizzle', 1, pan(at))
            shots.fire(at, at, new T.Vector3(0, 0, 1), 'blue', false)
          }
          feedback(level.hazards?.length ? 'Replacement cube released' : 'Emancipation grill')
          for (const key of ['blue', 'red'] as const)
            if (!sim.gates[key]) {
              gateDisplay.set(key, null)
              sight.classList.remove(key)
            }
          touch.setActivePortals(!!sim.gates.blue, !!sim.gates.red)
        }
        if (held !== sim.held) {
          audio.ambience(true, sim.held)
          touch.setHeld(sim.held)
        }
        if (sim.complete) {
          sessionStorage.setItem('aperture.solved.' + level.id, '1')
          // Best clear times persist locally; they only leave the device if the player joined the leaderboard.
          recordChamberClear(level.id, runMs, !!legendary)
          void syncLeaderboard()
          let result: string | undefined
          if (legendary) {
            recordLegendaryClear(level.id)
            result = `LEGENDARY CLEAR · ${legendaryTime(legendary.remaining)} LEFT · ${Math.ceil(legendary.hp)} HP`
            const summary = ui.app.querySelector<HTMLElement>('.legendary-result')!
            summary.textContent = result
            summary.hidden = false
            ui.app.querySelectorAll<HTMLElement>('[aria-current] .legendary-badge, [data-current] .legendary-badge').forEach(b => b.hidden = false)
          }
          if (next) void switchRoom(next, true, result)
          else {
            ui.app.querySelector('[aria-current]')?.classList.add('solved')
            audio.play('complete')
            audio.announce('complete')
            view('complete')
            if (document.pointerLockElement) document.exitPointerLock()
          }
          break
        }
      }
      if (legendary) ui.drawLegendary(legendary)
      if (sim.laserBurn > 0) {
        if (msg.textContent !== 'THERMAL BEAM HAZARD') msg.textContent = 'THERMAL BEAM HAZARD'
        if (now >= nextBurnAudio) {
          audio.play('burn', 0.72 + Math.min(0.45, sim.laserBurn * 0.12))
          nextBurnAudio = now + 420
        }
      } else if (!transferring && now > feedbackUntil && msg.textContent) msg.textContent = ''
    }
    if (mode !== 'plan' && (mode === 'play' || staticViewDirty)) {
      staticViewDirty = false
      if (mode === 'play') {
        drawPlayFrame(dt, now)
      } else {
        syncScene(sim, 1)
        r.shadowMap.autoUpdate = false
        feed?.update(r, mode === 'menu' ? iso : eye, now)
        r.render(scene, mode === 'menu' ? iso : eye)
      }
    }
    animationFrame = requestAnimationFrame(render)
  }
  animationFrame = requestAnimationFrame(render)
}
function showError(err: unknown) {
  console.error(err)
  document.querySelector('#enter')!.textContent = 'Unable to initialize 3D'
  document.querySelector('.brief')!.textContent =
    'This chamber requires a browser with WebGL 2 and WebAssembly enabled.'
}
void start(selectedLevel()).catch(showError)
// Catch up any clears made while offline (no-op unless the player opted into the leaderboard).
void syncLeaderboard()
