import { describe, expect, it } from 'vitest'
import { REST, STROLL_EDGE, restMs, stepToward, strollTarget, strolls } from '../src/renderer/src/state/petRoam'

describe('the floating pet’s wandering', () => {
  it('rests between beats, short mostly, never shorter or longer than its bounds', () => {
    expect(restMs(() => 0)).toBe(REST.minMs)
    expect(restMs(() => 0.999999)).toBe(REST.maxMs)
    const middle = restMs(() => 0.5)
    expect(middle).toBeGreaterThan(REST.minMs)
    expect(middle).toBeLessThan(REST.maxMs)
  })

  it('keeps resting on most beats', () => {
    expect(strolls(() => 0.1)).toBe(false)
    expect(strolls(() => 0.9)).toBe(true)
  })

  it('strolls toward the roomier side, far enough to cross some of the window, and stays inside it', () => {
    // At the left edge of a 1000 px window, a 100 px pet goes right, at least 110 px.
    const right = strollTarget(0, 100, 1000, () => 0)
    expect(right).toBeGreaterThanOrEqual(110)
    expect(right).toBeLessThanOrEqual(900)
    // At the right edge it goes left.
    expect(strollTarget(900, 100, 1000, () => 0)).toBeLessThan(900)
    // Never past the window, nor nearer its edges than a drag keeps it, whatever the draw.
    for (const r of [0, 0.3, 0.84, 0.86, 0.999]) {
      const x = strollTarget(450, 100, 1000, () => r)
      expect(x).toBeGreaterThanOrEqual(STROLL_EDGE)
      expect(x).toBeLessThanOrEqual(900 - STROLL_EDGE)
    }
    // No room, no stroll.
    expect(strollTarget(0, 300, 200, () => 0.5)).toBe(0)
  })

  it('steps toward its target at its speed, never past it', () => {
    expect(stepToward(0, 100, 0.5, 70)).toBe(35)
    expect(stepToward(100, 0, 0.5, 70)).toBe(65)
    expect(stepToward(90, 100, 1, 70)).toBe(100)
  })
})
