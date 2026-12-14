// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

// An idle agent's last action in the Room: its age counts up while nothing else changes (Asuka, 12-13: it sat at "8 s ago").
describe('the idle line', () => {
  afterEach(() => vi.useRealTimers())
  it('keeps counting how long ago', async () => {
    const path = '../src/renderer/src/studio/did'
    const { DidLine } = (await import(/* @vite-ignore */ path)) as { DidLine: (p: { did: unknown }) => string }
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-13T23:00:00Z'))
    const element = document.createElement('div')
    const root = createRoot(element)
    act(() => root.render(createElement(DidLine, { did: { kind: 'publish', what: 'Final v2', at: Date.now() - 8_000 } })))
    expect(element.textContent).toBe('Put Final v2 on the shelf · 8 s ago')
    act(() => void vi.advanceTimersByTime(120_000))
    expect(element.textContent).toBe('Put Final v2 on the shelf · 2 min ago')
    act(() => root.unmount())
  })
})
