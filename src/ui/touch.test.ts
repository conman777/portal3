import { describe, expect, it } from 'vitest'
import { computeStickVector, scaleTouchLook } from './touch'

describe('mobile touch controls math', () => {
  it('applies a deadzone near the thumbstick center', () => {
    const rest = computeStickVector(2, -1, 50)
    expect(rest.forward).toBe(0)
    expect(rest.strafe).toBe(0)
    expect(rest.sprint).toBe(false)
  })

  it('produces proportional analog walk and clamps to the outer sprint ring', () => {
    const walk = computeStickVector(0, -27, 50)
    expect(walk.forward).toBeGreaterThan(0.4)
    expect(walk.forward).toBeLessThan(0.65)
    expect(walk.strafe).toBeCloseTo(0, 6)
    expect(walk.sprint).toBe(false)

    const sprint = computeStickVector(60, -80, 50)
    expect(Math.hypot(sprint.offsetX, sprint.offsetY)).toBeCloseTo(50, 5)
    expect(Math.hypot(sprint.forward, sprint.strafe)).toBeCloseTo(1, 5)
    expect(sprint.sprint).toBe(true)
  })

  it('scales touch look deltas smoothly with slight acceleration on fast swipes', () => {
    const slow = scaleTouchLook(2, 0)
    const fast = scaleTouchLook(30, 0)
    expect(slow.dx).toBeGreaterThan(2)
    expect(fast.dx / 30).toBeGreaterThan(slow.dx / 2)
  })
})
