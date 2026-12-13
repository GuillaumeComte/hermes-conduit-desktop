// @vitest-environment happy-dom
/**
 * Agents' faces in Studio (Eric, 2026-12-13): a Hermes bot shows its own picture, else its starter face on the color
 * Hermes keeps for it, and the glow color the main window gives it (a pick on this computer first). Claude Code and
 * Codex keep their letter.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/renderer/src/state/glowColors', async orig => ({ ...(await orig<typeof import('../src/renderer/src/state/glowColors')>()), paletteOf: async () => [{ r: 30, g: 140, b: 200 }] }))

type Look = { color: string; avatar: string | null; face: number; kept?: string }
const LOOKS = '../src/renderer/src/studio/looks'
const { AgentFace, looksFrom, letterColor, useLooks } = (await import(/* @vite-ignore */ LOOKS)) as {
  AgentFace: (p: { name: string; look?: Look; className?: string }) => null
  useLooks: (v: unknown) => Record<string, Look>
  looksFrom: (read: unknown) => Promise<Record<string, Look>>
  letterColor: (name: string) => string
}

const HOST = 'http://127.0.0.1:9119'
const profiles = {
  profiles: [
    { name: 'default', is_default: true },
    { name: 'nahida', has_avatar: true, ui_meta: { 'hermes-bots': { color: '#4caf50' } } },
    { name: 'furina', ui_meta: { 'hermes-bots': { color: '#ff5577' } } }
  ]
}
const read = (avatars: Record<string, unknown> = {}) => ({
  agents: { 'hermes-nahida-ab12': { host: HOST, profile: 'nahida' }, 'hermes-furina-ab12': { host: HOST, profile: 'furina' }, 'hermes-gone-ab12': { host: HOST, profile: 'gone' } },
  hosts: { [HOST]: { profiles, avatars } }
})

describe('Studio agent looks', () => {
  beforeEach(() => localStorage.clear())

  it('gives a pictured bot its picture and a bot without one its starter face on its Hermes color', async () => {
    const looks = await looksFrom(read({ nahida: { found: true, mime: 'image/png', data: 'AAAA' } }))
    expect(looks['hermes-nahida-ab12']?.avatar).toBe('data:image/png;base64,AAAA')
    expect(looks['hermes-furina-ab12']).toMatchObject({ avatar: null, kept: '#ff5577', color: '#ff5577' })
    // a profile the dashboard no longer lists keeps its letter
    expect(looks['hermes-gone-ab12']).toBeUndefined()
  })

  it('takes the glow color from the picture, and a pick made on this computer before anything', async () => {
    const pictured = await looksFrom(read({ nahida: { found: true, mime: 'image/png', data: 'AAAA' } }))
    expect(pictured['hermes-nahida-ab12']?.color).not.toBe('#4caf50')
    localStorage.setItem(`conduit.glowPicks.${HOST}/`, JSON.stringify({ nahida: '#123456' }))
    const picked = await looksFrom(read({ nahida: { found: true, mime: 'image/png', data: 'AAAA' } }))
    expect(picked['hermes-nahida-ab12']?.color).toBe('#123456')
  })

  describe('AgentFace', () => {
    let root: Root
    let el: HTMLElement
    beforeEach(() => {
      el = document.createElement('div')
      document.body.append(el)
      root = createRoot(el)
    })
    afterEach(() => {
      act(() => root.unmount())
      el.remove()
    })

    it('reads again past main’s cache only for a color pick, never for another window’s other storage writes', async () => {
      const asked: { fresh: boolean }[] = []
      ;(window as unknown as { studio: unknown }).studio = { act: async (_id: string, a: { fresh: boolean }) => (asked.push(a), { ok: read() }) }
      const v = { id: 'p1', agents: [{ id: 'hermes-nahida-ab12', kind: 'hermes', host: HOST, profile: 'nahida', name: 'Nahida' }] }
      const Probe = () => (useLooks(v), null)
      await act(async () => root.render(createElement(Probe)))
      expect(asked).toEqual([expect.objectContaining({ fresh: false })])
      await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: 'conduit.chatMarks' })))
      expect(asked).toHaveLength(1)
      await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: `conduit.glowPicks.${HOST}/` })))
      expect(asked.map(x => x.fresh)).toEqual([false, true])
    })

    it('keeps a moving picture still, as the main window’s rows do', async () => {
      const gif = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
      const was = (globalThis as { createImageBitmap?: unknown }).createImageBitmap
      ;(globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => ({ width: 1, height: 1, close: () => {} })
      try {
        await act(async () => root.render(createElement(AgentFace, { name: 'Nahida', look: { color: '#1e8cc8', avatar: gif, face: 1 } })))
        await act(async () => await new Promise(r => setTimeout(r, 0)))
        const src = el.querySelector('.face img')?.getAttribute('src')
        expect(src).toBeTruthy()
        expect(src).not.toBe(gif)
      } finally {
        ;(globalThis as { createImageBitmap?: unknown }).createImageBitmap = was
      }
    })

    it('draws a picture, a starter face, or a letter', () => {
      act(() =>
        root.render(
          createElement('div', null, [
            createElement(AgentFace, { key: 'a', name: 'Nahida', look: { color: '#1e8cc8', avatar: 'data:image/png;base64,AAAA', face: 1 }, className: 'working' }),
            createElement(AgentFace, { key: 'b', name: 'Furina', look: { color: '#ff5577', avatar: null, face: 2, kept: '#ff5577' } }),
            createElement(AgentFace, { key: 'c', name: 'Claude' })
          ])
        )
      )
      const [a, b, c] = Array.from(el.querySelectorAll('.face')) as HTMLElement[]
      expect(a.className).toBe('face working pictured')
      expect(a.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
      expect(a.style.getPropertyValue('--face')).toBe('#1e8cc8')
      expect(b.querySelector('svg')).not.toBeNull()
      expect(c.textContent).toBe('C')
      expect(c.style.getPropertyValue('--face')).toBe(letterColor('Claude'))
    })
  })
})
