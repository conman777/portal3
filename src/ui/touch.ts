import type { ColorKey } from '../portal/math'

export interface TouchState {
  forward: number
  strafe: number
  sprint: boolean
  jumpHeld: boolean
  crouch: boolean
}

export interface TouchCallbacks {
  onLook: (dx: number, dy: number) => void
  onFire: (color: ColorKey) => void
  onJump: () => void
  onGrab: () => void
  onPlan: () => void
  onReset: () => void
  onReport?: () => void
  onMenu: () => void
  onPrevRoom: () => void
  onNextRoom: () => void
}

export function isTouchCapable() {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false
  const hasFine = window.matchMedia?.('(any-pointer: fine)').matches ?? false
  // Only default to mobile touch controls when primary input is coarse/touch without a desktop mouse.
  // Desktop browsers (e.g. Firefox on touch-capable laptops/monitors) often report maxTouchPoints > 0;
  // real finger taps still switch to touch mode via the touchstart listener in main.ts.
  return coarse && (noHover || !hasFine)
}

export function computeStickVector(dx: number, dy: number, maxRadius: number) {
  const distance = Math.hypot(dx, dy)
  const clamped = Math.min(distance, maxRadius)
  const ratio = maxRadius > 0 ? clamped / maxRadius : 0
  const deadzone = 0.08
  if (distance < 1e-4 || ratio <= deadzone) {
    return {
      offsetX: 0,
      offsetY: 0,
      forward: 0,
      strafe: 0,
      sprint: false,
    }
  }
  const ux = dx / distance
  const uy = dy / distance
  const scaled = (ratio - deadzone) / (1 - deadzone)
  return {
    offsetX: ux * clamped,
    offsetY: uy * clamped,
    forward: -uy * scaled,
    strafe: ux * scaled,
    sprint: ratio >= 0.9,
  }
}

export function scaleTouchLook(dx: number, dy: number) {
  const speed = Math.hypot(dx, dy)
  const accel = 1 + Math.min(1.15, speed / 34)
  return {
    dx: dx * 1.9 * accel,
    dy: dy * 1.9 * accel,
  }
}

function haptic(ms = 10) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // Ignore unsupported vibration environments (e.g. iOS Safari)
  }
}

export function createTouchControls(host: HTMLElement, callbacks: TouchCallbacks) {
  host.innerHTML = `
    <div class="touch-top" role="toolbar" aria-label="Mobile chamber controls">
      <button type="button" class="touch-chip" data-action="prev" aria-label="Previous chamber">‹</button>
      <button type="button" class="touch-chip" data-action="next" aria-label="Next chamber">›</button>
      <button type="button" class="touch-chip" data-action="plan" aria-label="Open blueprint">Plan</button>
      <button type="button" class="touch-chip" data-action="reset" aria-label="Reset chamber">Reset</button>
      <button type="button" class="touch-chip" data-action="report" aria-label="Copy bug report">Bug</button>
      <button type="button" class="touch-chip" data-action="menu" aria-label="Open menu">Menu</button>
    </div>
    <div class="touch-look-zone" aria-label="Drag to look"></div>
    <div class="touch-move-zone" aria-label="Movement thumbstick">
      <div class="stick-base">
        <span class="stick-ring"></span>
        <div class="stick-knob"></div>
      </div>
    </div>
    <div class="touch-actions" aria-label="Action controls">
      <button type="button" class="touch-btn crouch" data-action="crouch" aria-pressed="false">Crouch</button>
      <button type="button" class="touch-btn grab" data-action="grab" aria-pressed="false">Grab</button>
      <button type="button" class="touch-btn jump" data-action="jump">Jump</button>
      <button type="button" class="touch-btn portal-blue" data-action="blue" aria-label="Fire blue portal"><i></i><span>Blue</span></button>
      <button type="button" class="touch-btn portal-red" data-action="red" aria-label="Fire orange portal"><i></i><span>Orange</span></button>
    </div>
  `

  const state: TouchState = {
    forward: 0,
    strafe: 0,
    sprint: false,
    jumpHeld: false,
    crouch: false,
  }

  const abort = new AbortController()
  const opts = { signal: abort.signal, passive: false } as const

  const moveZone = host.querySelector<HTMLElement>('.touch-move-zone')!
  const lookZone = host.querySelector<HTMLElement>('.touch-look-zone')!
  const stickBase = host.querySelector<HTMLElement>('.stick-base')!
  const stickKnob = host.querySelector<HTMLElement>('.stick-knob')!
  const crouchBtn = host.querySelector<HTMLButtonElement>('[data-action="crouch"]')!
  const grabBtn = host.querySelector<HTMLButtonElement>('[data-action="grab"]')!
  const jumpBtn = host.querySelector<HTMLButtonElement>('[data-action="jump"]')!
  const blueBtn = host.querySelector<HTMLButtonElement>('[data-action="blue"]')!
  const redBtn = host.querySelector<HTMLButtonElement>('[data-action="red"]')!

  let movePointerId: number | null = null
  let moveOriginX = 0
  let moveOriginY = 0
  let lookPointerId: number | null = null
  let lastLookX = 0
  let lastLookY = 0
  let jumpPointerId: number | null = null

  function clearStick() {
    movePointerId = null
    state.forward = 0
    state.strafe = 0
    state.sprint = false
    stickBase.classList.remove('active', 'sprinting')
    stickBase.style.removeProperty('--stick-x')
    stickBase.style.removeProperty('--stick-y')
    stickKnob.style.transform = 'translate3d(0px, 0px, 0)'
  }

  function updateStick(clientX: number, clientY: number) {
    const radius = Math.max(36, stickBase.clientWidth * 0.44)
    const vec = computeStickVector(clientX - moveOriginX, clientY - moveOriginY, radius)
    state.forward = vec.forward
    state.strafe = vec.strafe
    state.sprint = vec.sprint
    stickBase.classList.toggle('sprinting', vec.sprint)
    stickKnob.style.transform = `translate3d(${vec.offsetX.toFixed(1)}px, ${vec.offsetY.toFixed(1)}px, 0)`
  }

  moveZone.addEventListener(
    'pointerdown',
    (e) => {
      if (movePointerId !== null) return
      e.preventDefault()
      e.stopPropagation()
      movePointerId = e.pointerId
      moveZone.setPointerCapture?.(e.pointerId)
      const rect = moveZone.getBoundingClientRect()
      const half = stickBase.clientWidth / 2 || 56
      const localX = Math.max(half + 8, Math.min(rect.width - half - 8, e.clientX - rect.left))
      const localY = Math.max(half + 8, Math.min(rect.height - half - 8, e.clientY - rect.top))
      moveOriginX = rect.left + localX
      moveOriginY = rect.top + localY
      stickBase.style.setProperty('--stick-x', `${localX}px`)
      stickBase.style.setProperty('--stick-y', `${localY}px`)
      stickBase.classList.add('active')
      updateStick(e.clientX, e.clientY)
    },
    opts,
  )

  moveZone.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== movePointerId) return
      e.preventDefault()
      updateStick(e.clientX, e.clientY)
    },
    opts,
  )

  const endMove = (e: PointerEvent) => {
    if (e.pointerId !== movePointerId) return
    e.preventDefault()
    clearStick()
  }
  moveZone.addEventListener('pointerup', endMove, opts)
  moveZone.addEventListener('pointercancel', endMove, opts)

  lookZone.addEventListener(
    'pointerdown',
    (e) => {
      if (lookPointerId !== null) return
      e.preventDefault()
      lookPointerId = e.pointerId
      lastLookX = e.clientX
      lastLookY = e.clientY
      lookZone.setPointerCapture?.(e.pointerId)
    },
    opts,
  )

  lookZone.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== lookPointerId) return
      e.preventDefault()
      const rawDx = e.clientX - lastLookX
      const rawDy = e.clientY - lastLookY
      lastLookX = e.clientX
      lastLookY = e.clientY
      if (Math.abs(rawDx) > 180 || Math.abs(rawDy) > 180) return
      const scaled = scaleTouchLook(rawDx, rawDy)
      callbacks.onLook(scaled.dx, scaled.dy)
    },
    opts,
  )

  const endLook = (e: PointerEvent) => {
    if (e.pointerId !== lookPointerId) return
    lookPointerId = null
  }
  lookZone.addEventListener('pointerup', endLook, opts)
  lookZone.addEventListener('pointercancel', endLook, opts)

  function bindTap(button: HTMLButtonElement, fn: () => void, ms = 10) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault()
        e.stopPropagation()
        button.classList.add('pressed')
        haptic(ms)
        fn()
      },
      opts,
    )
    const release = () => button.classList.remove('pressed')
    button.addEventListener('pointerup', release, opts)
    button.addEventListener('pointercancel', release, opts)
    button.addEventListener('pointerleave', release, opts)
  }

  bindTap(blueBtn, () => callbacks.onFire('blue'), 12)
  bindTap(redBtn, () => callbacks.onFire('red'), 12)
  bindTap(grabBtn, () => callbacks.onGrab(), 10)
  bindTap(
    crouchBtn,
    () => {
      state.crouch = !state.crouch
      crouchBtn.classList.toggle('active', state.crouch)
      crouchBtn.setAttribute('aria-pressed', String(state.crouch))
    },
    8,
  )

  jumpBtn.addEventListener(
    'pointerdown',
    (e) => {
      e.preventDefault()
      e.stopPropagation()
      jumpPointerId = e.pointerId
      jumpBtn.setPointerCapture?.(e.pointerId)
      state.jumpHeld = true
      jumpBtn.classList.add('pressed')
      haptic(10)
      callbacks.onJump()
    },
    opts,
  )
  const endJump = (e: PointerEvent) => {
    if (e.pointerId !== jumpPointerId) return
    jumpPointerId = null
    state.jumpHeld = false
    jumpBtn.classList.remove('pressed')
  }
  jumpBtn.addEventListener('pointerup', endJump, opts)
  jumpBtn.addEventListener('pointercancel', endJump, opts)

  const chipActions: Record<string, () => void> = {
    prev: callbacks.onPrevRoom,
    next: callbacks.onNextRoom,
    plan: callbacks.onPlan,
    reset: callbacks.onReset,
    report: () => callbacks.onReport?.(),
    menu: callbacks.onMenu,
  }
  host.querySelectorAll<HTMLButtonElement>('.touch-chip').forEach((chip) => {
    const action = chip.dataset.action
    if (action && chipActions[action]) bindTap(chip, chipActions[action], 8)
  })

  return {
    state,
    setHeld(held: boolean) {
      grabBtn.textContent = held ? 'Drop' : 'Grab'
      grabBtn.classList.toggle('active', held)
      grabBtn.setAttribute('aria-pressed', String(held))
    },
    setActivePortals(blue: boolean, red: boolean) {
      blueBtn.classList.toggle('active', blue)
      redBtn.classList.toggle('active', red)
    },
    reset() {
      clearStick()
      lookPointerId = null
      jumpPointerId = null
      state.jumpHeld = false
      state.crouch = false
      jumpBtn.classList.remove('pressed')
      crouchBtn.classList.remove('active')
      crouchBtn.setAttribute('aria-pressed', 'false')
    },
    dispose() {
      abort.abort()
    },
  }
}
