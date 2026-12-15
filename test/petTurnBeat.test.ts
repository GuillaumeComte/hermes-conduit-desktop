// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from './hookHarness'

type Activity = { running?: boolean; failed?: boolean }
type Beat = { done?: boolean; failed?: boolean }
type UseTurnBeat = (activity: Activity, subject?: string) => Beat

async function load(): Promise<UseTurnBeat> {
  const path = '../src/renderer/src/components/FloatingPet.tsx'
  return ((await import(/* @vite-ignore */ path)) as { useTurnBeat: UseTurnBeat }).useTurnBeat
}

describe('the floating pet’s turn-end beat', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('lasts 1.6 s from when it starts, whatever changes meanwhile', async () => {
    const useTurnBeat = await load()
    const hook = renderHook(({ a, s }: { a: Activity; s: string }) => useTurnBeat(a, s), { a: { running: true }, s: 'furina' })
    hook.rerender({ a: { running: false }, s: 'furina' })
    expect(hook.result()).toEqual({ done: true })
    hook.rerender({ a: { running: false, failed: false }, s: 'furina' })
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(hook.result()).toEqual({ done: true })
    await act(() => vi.advanceTimersByTimeAsync(700))
    expect(hook.result()).toEqual({})
    hook.unmount()
  })

  it('is no beat when another bot is shown', async () => {
    const useTurnBeat = await load()
    const hook = renderHook(({ a, s }: { a: Activity; s: string }) => useTurnBeat(a, s), { a: { running: true }, s: 'furina' })
    hook.rerender({ a: { running: false }, s: 'yelan' })
    expect(hook.result()).toEqual({})
    hook.unmount()
  })

  it('is no beat when another chat of the same bot is shown', async () => {
    const useTurnBeat = await load()
    const hook = renderHook(({ a, s }: { a: Activity; s: string }) => useTurnBeat(a, s), { a: { running: true }, s: 'furina\nchat-a' })
    hook.rerender({ a: { running: false }, s: 'furina\nchat-b' })
    expect(hook.result()).toEqual({})
    hook.unmount()
  })

  it('is no beat when the new chat’s first render still carries the old one’s running turn', async () => {
    const useTurnBeat = await load()
    const hook = renderHook(({ a, s }: { a: Activity; s: string }) => useTurnBeat(a, s), { a: { running: true }, s: 'furina\nchat-a' })
    hook.rerender({ a: { running: true }, s: 'furina\nchat-b' })
    hook.rerender({ a: { running: false }, s: 'furina\nchat-b' })
    expect(hook.result()).toEqual({})
    // The new chat's own turn still waves when it ends.
    hook.rerender({ a: { running: true }, s: 'furina\nchat-b' })
    hook.rerender({ a: { running: false }, s: 'furina\nchat-b' })
    expect(hook.result()).toEqual({ done: true })
    hook.unmount()
  })

  it('fails when the turn ends in an error', async () => {
    const useTurnBeat = await load()
    const hook = renderHook(({ a, s }: { a: Activity; s: string }) => useTurnBeat(a, s), { a: { running: true }, s: 'furina' })
    hook.rerender({ a: { running: false, failed: true }, s: 'furina' })
    expect(hook.result()).toEqual({ failed: true })
    hook.unmount()
  })
})
