import { describe, expect, it, vi } from 'vitest'
import { LOOKS_FOR_MS, LOOKS_WAIT_MS, LooksCache } from '../src/main/studio/looks'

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

  it('gives the faces it had while a read again hangs, and the new ones once it lands', async () => {
    vi.useFakeTimers()
    try {
      const c = new LooksCache()
      await c.forHost('h', link(async () => roster), false)
      let land: (v: unknown) => void = () => undefined
      const hung = link(() => new Promise(r => (land = r)))
      const meanwhile = c.forHost('h', hung, true)
      await vi.advanceTimersByTimeAsync(LOOKS_WAIT_MS)
      expect(await meanwhile).toMatchObject({ profiles: roster })
      const newer = { profiles: [{ name: 'furina', has_avatar: true }] }
      land(newer)
      await vi.advanceTimersByTimeAsync(0)
      expect(await c.forHost('h', hung, false)).toMatchObject({ profiles: newer })
      // a read again that fails gives what it had
      expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: newer })
    } finally {
      vi.useRealTimers()
    }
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
    // it gives the faces read before it
    expect(await first).toMatchObject({ profiles: roster })
    expect(await second).toMatchObject({ profiles: roster })
    const calls = l.calls.mock.calls.length
    expect(await c.forHost('h', l, false)).toMatchObject({ profiles: roster })
    expect(l.calls.mock.calls.length).toBe(calls)
    // a replaced read that lands late never puts its older faces back
    const older = { profiles: [{ name: 'old', has_avatar: false }] }
    let late: (v: unknown) => void = () => undefined
    const behind = c.forHost('h', link(() => new Promise(r => (late = r))), true)
    const newer = { profiles: [{ name: 'new', has_avatar: false }] }
    expect(await c.forHost('h', link(async () => newer), true)).toMatchObject({ profiles: newer })
    late(older)
    await behind
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: newer })
    // but when the read that replaced it failed, its faces are still the newest there are
    const later = { profiles: [{ name: 'later', has_avatar: false }] }
    let land: (v: unknown) => void = () => undefined
    const slowOne = c.forHost('h', link(() => new Promise(r => (land = r))), true)
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: newer })
    land(later)
    expect(await slowOne).toMatchObject({ profiles: later })
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: later })
    // and a read two newer ones replaced, one of them good, never puts its faces over that good one
    const oldest = { profiles: [{ name: 'oldest', has_avatar: false }] }
    let land2: (v: unknown) => void = () => undefined
    const stuck = c.forHost('h', link(() => new Promise(r => (land2 = r))), true)
    const good = { profiles: [{ name: 'good', has_avatar: false }] }
    expect(await c.forHost('h', link(async () => good), true)).toMatchObject({ profiles: good })
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: good })
    land2(oldest)
    await stuck
    expect(await c.forHost('h', link(async () => Promise.reject(new Error('down'))), true)).toMatchObject({ profiles: good })
  })
})
