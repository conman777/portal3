export type Sound =
  | 'catapult'
  | 'transit'
  | 'complete'
  | 'lock'
  | 'blue'
  | 'red'
  | 'reject'
  | 'warp'
  | 'press'
  | 'release'
  | 'door'
  | 'step'
  | 'land'
  | 'pickup'
  | 'drop'
  | 'impact'
  | 'fizzle'
  | 'splash'
  | 'burn'
  | 'dropper'
  | 'pedestal'
  | 'tick'
  | 'relay'

interface SampleSpec {
  files: string[]
  gain: number
  reverb: number
  jitter?: number
  panSweep?: boolean
}

const SAMPLES: Record<Sound, SampleSpec> = {
  blue: { files: ['portal-blue-0', 'portal-blue-1', 'portal-blue-2'], gain: 0.78, reverb: 0.36, jitter: 0.025 },
  red: { files: ['portal-red-0', 'portal-red-1', 'portal-red-2'], gain: 0.78, reverb: 0.36, jitter: 0.025 },
  reject: { files: ['portal-reject'], gain: 0.62, reverb: 0.24, jitter: 0.04 },
  warp: { files: ['portal-warp'], gain: 0.85, reverb: 0.42, panSweep: true },
  step: {
    files: ['step-0', 'step-1', 'step-2', 'step-3', 'step-4'],
    gain: 0.56,
    reverb: 0.28,
    jitter: 0.06,
  },
  land: { files: ['land'], gain: 0.78, reverb: 0.34, jitter: 0.04 },
  pickup: { files: ['pickup'], gain: 0.64, reverb: 0.26, jitter: 0.03 },
  drop: { files: ['drop'], gain: 0.78, reverb: 0.12, jitter: 0.03 },
  press: { files: ['button-press'], gain: 0.78, reverb: 0.32 },
  release: { files: ['button-release'], gain: 0.66, reverb: 0.28 },
  door: { files: ['door-open'], gain: 0.82, reverb: 0.4 },
  impact: { files: ['impact-0', 'impact-1'], gain: 0.74, reverb: 0.36, jitter: 0.07 },
  lock: { files: ['laser-lock'], gain: 0.76, reverb: 0.42 },
  fizzle: { files: ['fizzle'], gain: 0.76, reverb: 0.38, jitter: 0.04 },
  splash: { files: ['water-splash'], gain: 0.84, reverb: 0.42, jitter: 0.05 },
  burn: { files: ['laser-burn'], gain: 0.72, reverb: 0.24, jitter: 0.06 },
  dropper: { files: ['dropper-release'], gain: 0.74, reverb: 0.38, jitter: 0.03 },
  pedestal: { files: ['pedestal-press'], gain: 0.78, reverb: 0.3 },
  tick: { files: ['timer-tick'], gain: 0.52, reverb: 0.2 },
  relay: { files: ['relay-chime'], gain: 0.74, reverb: 0.42 },
  catapult: { files: ['catapult'], gain: 0.88, reverb: 0.36, jitter: 0.03 },
  transit: { files: ['transit-chime'], gain: 0.86, reverb: 0.3 },
  complete: { files: ['course-complete'], gain: 0.86, reverb: 0.28 },
}

const CORE_PRELOAD = [
  'chamber-ir',
  'ambience-lab',
  'hold-hum',
  'portal-blue-0',
  'portal-red-0',
  'portal-reject',
  'portal-warp',
  'step-0',
  'step-1',
  'land',
  'pickup',
  'drop',
]

const DEFERRED_PRELOAD = [
  'portal-blue-1',
  'portal-blue-2',
  'portal-red-1',
  'portal-red-2',
  'step-2',
  'step-3',
  'step-4',
  'button-press',
  'button-release',
  'door-open',
  'impact-0',
  'impact-1',
  'fizzle',
  'transit-chime',
]

let preloaded = false
function schedulePreload(engine: SharedEngine, names: string[], index = 0) {
  if (index >= names.length || engine.ctx.state === 'closed') return
  const batch = names.slice(index, index + 4)
  void Promise.all(batch.map((name) => loadBuffer(engine, name))).then(() => {
    if (index + 4 < names.length) setTimeout(() => schedulePreload(engine, names, index + 4), 120)
  })
}

// Shared persistent audio engine across chamber transitions so Lyria chimes ring
// smoothly across Chamberlock fades and decoded buffers stay warm in RAM.
interface SharedEngine {
  ctx: AudioContext
  master: GainNode
  dry: GainNode
  reverbSend: GainNode
  convolver: ConvolverNode
  buffers: Map<string, AudioBuffer>
  loading: Map<string, Promise<AudioBuffer | null>>
  irLoaded: boolean
}

let shared: SharedEngine | null = null
const announced = new Set<string>()
let activeVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null

function getEngine(): SharedEngine | null {
  if (typeof AudioContext === 'undefined') return null
  if (shared && shared.ctx.state !== 'closed') return shared
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0.82
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -10
  compressor.knee.value = 14
  compressor.ratio.value = 3.5
  compressor.attack.value = 0.004
  compressor.release.value = 0.14
  master.connect(compressor).connect(ctx.destination)

  const dry = ctx.createGain()
  dry.gain.value = 1
  dry.connect(master)

  const convolver = ctx.createConvolver()
  // Soft brief fallback IR until chamber-ir.m4a finishes decoding (~20ms)
  const irLen = Math.ceil(ctx.sampleRate * 0.45)
  const fallbackIr = ctx.createBuffer(2, irLen, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = fallbackIr.getChannelData(ch)
    for (let i = 0; i < irLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / irLen) ** 3 * 0.15
  }
  convolver.buffer = fallbackIr

  const reverbSend = ctx.createGain()
  reverbSend.gain.value = 0.46
  reverbSend.connect(convolver).connect(master)

  shared = {
    ctx,
    master,
    dry,
    reverbSend,
    convolver,
    buffers: new Map(),
    loading: new Map(),
    irLoaded: false,
  }
  return shared
}

function loadBuffer(engine: SharedEngine, name: string): Promise<AudioBuffer | null> {
  const cached = engine.buffers.get(name)
  if (cached) return Promise.resolve(cached)
  const inflight = engine.loading.get(name)
  if (inflight) return inflight
  const promise = fetch(
    name === 'drop'
      ? new URL('./cube-release.wav', import.meta.url)
      : `${import.meta.env.BASE_URL}assets/sfx/${name}.m4a`,
  )
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((raw) => (raw ? engine.ctx.decodeAudioData(raw) : null))
    .then((buf) => {
      if (buf) {
        engine.buffers.set(name, buf)
        if (name === 'chamber-ir' && !engine.irLoaded) {
          engine.irLoaded = true
          engine.convolver.buffer = buf
        }
      }
      return buf
    })
    .catch(() => null)
  engine.loading.set(name, promise)
  return promise
}

interface LoopChannel {
  gain: GainNode
  panner?: StereoPannerNode
  source?: AudioBufferSourceNode
  started: boolean
}

export class Synth {
  constructor(private laser = false) {}
  private engine: SharedEngine | null = null
  private disposed = false
  private lastIndex = new Map<string, number>()
  private playing = false
  private holding = false
  private bed?: LoopChannel
  private hold?: LoopChannel
  private bridgeLoop?: LoopChannel
  private funnelLoop?: LoopChannel
  private laserLoop?: { osc: OscillatorNode; gain: GainNode }
  private announceTimer?: ReturnType<typeof setTimeout>

  private ensureLoop(name: string, target: LoopChannel) {
    const engine = this.engine
    if (!engine || target.started || this.disposed) return
    target.started = true
    void loadBuffer(engine, name).then((buf) => {
      if (!buf || this.disposed || engine.ctx.state === 'closed') return
      const source = engine.ctx.createBufferSource()
      source.buffer = buf
      source.loop = true
      source.connect(target.gain)
      source.start()
      target.source = source
    })
  }

  unlock() {
    if (this.disposed) return
    const engine = (this.engine = getEngine())
    if (!engine) return
    void engine.ctx.resume().catch(() => {})

    if (!this.bed) {
      const bedGain = engine.ctx.createGain()
      bedGain.gain.value = 0
      bedGain.connect(engine.dry)
      this.bed = { gain: bedGain, started: false }
      this.ensureLoop('ambience-lab', this.bed)

      const holdGain = engine.ctx.createGain()
      holdGain.gain.value = 0
      holdGain.connect(engine.dry)
      this.hold = { gain: holdGain, started: false }
      this.ensureLoop('hold-hum', this.hold)

      if (this.laser) {
        const gain = engine.ctx.createGain()
        gain.gain.value = 0
        const filter = engine.ctx.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = 285
        filter.Q.value = 3.2
        const osc = engine.ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.value = 123
        osc.connect(filter).connect(gain).connect(engine.dry)
        osc.start()
        this.laserLoop = { osc, gain }
      }

      if (!preloaded) {
        preloaded = true
        schedulePreload(engine, [...CORE_PRELOAD, ...DEFERRED_PRELOAD])
      }
    }
    this.syncLoops()
  }

  private syncLoops() {
    const engine = this.engine
    if (!engine || this.disposed) return
    const now = engine.ctx.currentTime
    this.bed?.gain.gain.setTargetAtTime(this.playing ? 0.32 : 0, now, 0.25)
    this.hold?.gain.gain.setTargetAtTime(this.playing && this.holding ? 0.22 : 0, now, 0.08)
    this.laserLoop?.gain.gain.setTargetAtTime(this.playing ? 0.022 : 0, now, 0.14)
    if (!this.playing) {
      this.bridgeLoop?.gain.gain.setTargetAtTime(0, now, 0.08)
      this.funnelLoop?.gain.gain.setTargetAtTime(0, now, 0.08)
    }
  }

  ambience(playing: boolean, held: boolean) {
    this.playing = playing
    this.holding = held
    this.syncLoops()
  }

  bridge(pan: number, distance: number) {
    const engine = this.engine
    if (!engine || this.disposed) return
    if (!this.bridgeLoop) {
      const gain = engine.ctx.createGain()
      const panner = engine.ctx.createStereoPanner()
      gain.gain.value = 0
      gain.connect(panner)
      panner.connect(engine.dry)
      panner.connect(engine.reverbSend)
      this.bridgeLoop = { gain, panner, started: false }
      this.ensureLoop('bridge-hum', this.bridgeLoop)
    }
    const now = engine.ctx.currentTime
    this.bridgeLoop.panner?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08)
    const level = this.playing ? 0.34 / (1 + distance * 0.24) : 0
    this.bridgeLoop.gain.gain.setTargetAtTime(level, now, 0.1)
  }

  funnel(pan: number, distance: number, reversed = false) {
    const engine = this.engine
    if (!engine || this.disposed) return
    if (!this.funnelLoop) {
      const gain = engine.ctx.createGain()
      const panner = engine.ctx.createStereoPanner()
      gain.gain.value = 0
      gain.connect(panner)
      panner.connect(engine.dry)
      panner.connect(engine.reverbSend)
      this.funnelLoop = { gain, panner, started: false }
      this.ensureLoop('funnel-hum', this.funnelLoop)
    }
    const now = engine.ctx.currentTime
    this.funnelLoop.panner?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08)
    if (this.funnelLoop.source)
      this.funnelLoop.source.playbackRate.setTargetAtTime(reversed ? 0.84 : 1.04, now, 0.12)
    const level = this.playing ? 0.36 / (1 + distance * 0.22) : 0
    this.funnelLoop.gain.gain.setTargetAtTime(level, now, 0.1)
  }

  announce(id: string) {
    if (this.disposed || announced.has(id)) return
    const engine = (this.engine ??= getEngine())
    if (!engine) return
    announced.add(id)
    const file = `vo-${id}`
    if (this.announceTimer) clearTimeout(this.announceTimer)
    const delayMs = id === 'complete' ? 900 : 420
    this.announceTimer = setTimeout(() => {
      if (this.disposed) return
      void loadBuffer(engine, file).then((buf) => {
        if (!buf || this.disposed || engine.ctx.state === 'closed') return
        if (!this.playing && id !== 'complete') return
        if (activeVoice) {
          try {
            activeVoice.gain.gain.setTargetAtTime(0.0001, engine.ctx.currentTime, 0.04)
            activeVoice.source.stop(engine.ctx.currentTime + 0.12)
          } catch {
            // Ignore already-stopped voice
          }
          activeVoice = null
        }
        const source = engine.ctx.createBufferSource()
        source.buffer = buf
        const gain = engine.ctx.createGain()
        gain.gain.value = 0.72
        const wet = engine.ctx.createGain()
        wet.gain.value = 0.34
        source.connect(gain)
        gain.connect(engine.dry)
        gain.connect(wet).connect(engine.reverbSend)
        activeVoice = { source, gain }
        source.onended = () => {
          if (activeVoice?.source === source) activeVoice = null
          source.disconnect()
          gain.disconnect()
          wet.disconnect()
        }
        source.start()
      })
    }, delayMs)
  }

  play(key: Sound, strength = 1, pan = 0) {
    const engine = this.engine
    if (!engine || this.disposed || engine.ctx.state === 'closed') return
    const spec = SAMPLES[key]
    if (!spec) return
    let idx = 0
    if (spec.files.length > 1) {
      const prev = this.lastIndex.get(key) ?? -1
      idx = Math.floor(Math.random() * spec.files.length)
      if (idx === prev) idx = (idx + 1) % spec.files.length
      this.lastIndex.set(key, idx)
    }
    const file = spec.files[idx]
    const playBuffer = (buf: AudioBuffer) => {
      if (this.disposed && key !== 'transit' && key !== 'complete') return
      if (engine.ctx.state === 'closed') return
      const now = engine.ctx.currentTime
      const source = engine.ctx.createBufferSource()
      source.buffer = buf
      if (spec.jitter) source.playbackRate.value = 1 + (Math.random() * 2 - 1) * spec.jitter
      const gain = engine.ctx.createGain()
      gain.gain.value = Math.min(1.4, Math.max(0.02, spec.gain * strength))
      const stereo = engine.ctx.createStereoPanner()
      const clampedPan = Math.max(-1, Math.min(1, pan))
      stereo.pan.setValueAtTime(clampedPan, now)
      if (spec.panSweep) stereo.pan.linearRampToValueAtTime(-clampedPan, now + Math.min(0.45, buf.duration))
      const wet = engine.ctx.createGain()
      wet.gain.value = spec.reverb
      source.connect(gain).connect(stereo)
      stereo.connect(engine.dry)
      stereo.connect(wet).connect(engine.reverbSend)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        stereo.disconnect()
        wet.disconnect()
      }
      source.start(now)
    }
    const cached = engine.buffers.get(file)
    if (cached) playBuffer(cached)
    else void loadBuffer(engine, file).then((buf) => buf && playBuffer(buf))
  }

  dispose() {
    this.disposed = true
    if (this.announceTimer) clearTimeout(this.announceTimer)
    const engine = this.engine
    if (!engine || engine.ctx.state === 'closed') return
    const now = engine.ctx.currentTime
    for (const loop of [this.bed, this.hold, this.bridgeLoop, this.funnelLoop]) {
      if (!loop) continue
      loop.gain.gain.setTargetAtTime(0, now, 0.04)
      if (loop.source) {
        try {
          loop.source.stop(now + 0.18)
        } catch {
          // Ignore already stopped
        }
      }
      setTimeout(() => {
        try {
          loop.source?.disconnect()
          loop.gain.disconnect()
          loop.panner?.disconnect()
        } catch {
          // Ignore already disconnected
        }
      }, 240)
    }
    if (this.laserLoop) {
      const laserLoop = this.laserLoop
      laserLoop.gain.gain.setTargetAtTime(0, now, 0.04)
      try {
        laserLoop.osc.stop(now + 0.18)
      } catch {
        // Ignore already stopped
      }
      setTimeout(() => {
        try {
          laserLoop.osc.disconnect()
          laserLoop.gain.disconnect()
        } catch {
          // Ignore already disconnected
        }
      }, 240)
    }
    if (activeVoice) {
      try {
        activeVoice.gain.gain.setTargetAtTime(0, now, 0.04)
        activeVoice.source.stop(now + 0.16)
      } catch {
        // Ignore already stopped
      }
      activeVoice = null
    }
  }
}
