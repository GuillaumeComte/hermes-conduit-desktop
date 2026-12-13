// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { settle } from './hookHarness'

// The Studio tab beside a bot's chat, drawn (desktop#1608's review: what it counts as not sent yet).
let root: Root
let element: HTMLElement
let Panel: (p: Record<string, unknown>) => null
const sent: unknown[] = []
beforeEach(async () => {
  sent.length = 0
  ;(window as unknown as { conduit: unknown }).conduit = {
    studioBesideNote: async (...a: unknown[]) => {
      sent.push(a)
      throw new Error('FFmpeg wasn’t found')
    },
    openStudio: () => {}
  }
  element = document.createElement('div')
  document.body.append(element)
  root = createRoot(element)
  const path = '../src/renderer/src/components/StudioPanel'
  Panel = ((await import(/* @vite-ignore */ path)) as { StudioPanel: typeof Panel }).StudioPanel
})
afterEach(() => {
  act(() => root.unmount())
  element.remove()
})

const view = (changes: { kind: string; status: string }[], id = 'p1', working: unknown = null) => ({
  id,
  title: 'Opening',
  files: 'http://127.0.0.1:1/p/p1/file?k=k',
  cuts: { working },
  changes: changes.map((c, n) => ({ id: `C-${n + 1}`, text: 'x', ...c })),
  notes: [],
  agents: [],
  log: [],
  problem: null
})

async function draw(v: ReturnType<typeof view>) {
  act(() => root.render(createElement(Panel, { view: v, host: 'h', profile: 'nahida', onClose: () => {} })))
  await settle()
}

describe('Studio beside a bot’s chat, drawn', () => {
  it('counts only drafts not sent yet, never pins, parked looks or what went', async () => {
    await draw(view([{ kind: 'change', status: 'sent' }, { kind: 'keep', status: 'kept' }, { kind: 'look', status: 'parked' }]))
    expect(element.textContent).not.toContain('not sent yet')
    await draw(view([{ kind: 'change', status: 'sent' }, { kind: 'change', status: 'draft' }]))
    expect(element.textContent).toContain('1 of your changes not sent yet')
  })

  it('leaves no half-typed note behind when another bot’s production comes up', async () => {
    const cut = { file: '/films/a/.conduit-studio/cuts/working.mp4', items: [] }
    await draw(view([], 'p1', cut))
    const box = element.querySelector('textarea')!
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    act(() => {
      set.call(box, 'Warmer light here')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(element.querySelector('textarea')!.value).toBe('Warmer light here')
    await draw(view([], 'p2', cut))
    expect(element.querySelector('textarea')!.value).toBe('')
  })
  it('shows an idle agent’s last action with its age, not the line it set before going quiet', async () => {
    const v = view([])
    const nahida = { id: 'hermes-nahida', name: 'Nahida', kind: 'hermes', state: 'idle', status: 'Plaza rebuild looks good; next up is the shrine fight', did: { kind: 'publish', what: 'Plaza v3', at: Date.now() - 5 * 60_000 } }
    await draw({ ...v, agents: [nahida] } as unknown as ReturnType<typeof view>)
    expect(element.querySelector('.studio-beside-agent .state')!.textContent).toBe('Put Plaza v3 on the shelf · 5 min ago')
    // a kind a newer Studio saved (or one that names a property every object has) says only when
    for (const kind of ['future', '__proto__', 'toString']) {
      await draw({ ...v, agents: [{ ...nahida, did: { kind, at: Date.now() - 2 * 60_000 } }] } as unknown as ReturnType<typeof view>)
      expect(element.querySelector('.studio-beside-agent .state')!.textContent).toBe('2 min ago')
    }
    await draw({ ...v, agents: [{ ...nahida, state: 'working' }] } as unknown as ReturnType<typeof view>)
    expect(element.querySelector('.studio-beside-agent .state')!.textContent).toContain('shrine fight')
  })
})
