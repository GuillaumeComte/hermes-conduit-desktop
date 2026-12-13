import { describe, expect, it, vi } from 'vitest'
import { LOOKS_FOR_MS, LooksCache } from '../src/main/studio/looks'

const link = (answer: () => Promise<unknown>, open = true) => {
  const rpc = vi.fn(async (method: string, params?: Record<string, unknown>) => (method === 'profiles.list' ? answer() : { url: `pic:${String(params?.name)}` }))
  return { isOpen: () => open, rpc: rpc as unknown as <T>(m: string, p?: Record<string, unknown>) => Promise<T>, calls: rpc }
}
const roster = { profiles: [{ name: 'nahida', has_avatar: true }, { name: 'furina', has_avatar: false }] }

describe('Studio bot looks, per dashboard', () => {
  it('reads a dashboard once in a while, again when asked fresh, and the pictured bots only', async () => {
    let now = 1000
    const c = new LooksCache(() => now)
    const l = link(async () => roster)
    expect(await c.forHost('h', l, false)).toEqual({ profiles: roster, avatars: { nahida: { url: 'pic:nahida' } } })
    await c.forHost('h', l, false)
    expect(l.calls.mock.calls.filter(x => x[0] === 'profiles.list')).toHaveLength(1)
    await c.forHost('h', l, true)
    expect(l.calls.mock.calls.filter(x => x[0] === 'profiles.list')).toHaveLength(2)
    now += LOOKS_FOR_MS + 1
    await c.forHost('h', l, false)
    expect(l.calls.mock.calls.filter(x => x[0] === 'profiles.list')).toHaveLength(3)
  })

  it('keeps the last faces while a dashboard is closed, and gives none for one never read', async () => {
    const c = new LooksCache()
    expect(await c.forHost('h', link(async () => roster, false), false)).toBeUndefined()
    expect(await c.forHost('h', null, false)).toBeUndefined()
    await c.forHost('h', link(async () => roster), false)
    const closed = link(async () => roster, false)
    expect(await c.forHost('h', closed, true)).toMatchObject({ profiles: roster })
    expect(closed.calls).not.toHaveBeenCalled()
  })

  it('tries a failed read again next time, and a late failure never drops a newer read', async () => {
    const c = new LooksCache()
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), false)).toBeUndefined()
    const l = link(async () => roster)
    expect(await c.forHost('h', l, false)).toMatchObject({ profiles: roster })
    // a slow read that fails after a fresh one replaced it
    let fail: (e: Error) => void = () => undefined
    const slow = link(() => new Promise((_, rej) => (fail = rej)))
    const first = c.forHost('h', slow, true)
    const second = c.forHost('h', l, true)
    fail(new Error('late'))
    expect(await first).toBeUndefined()
    expect(await second).toMatchObject({ profiles: roster })
    const calls = l.calls.mock.calls.length
    expect(await c.forHost('h', l, false)).toMatchObject({ profiles: roster })
    expect(l.calls.mock.calls.length).toBe(calls)
  })
})
