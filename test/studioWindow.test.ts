// @vitest-environment happy-dom
/**
 * The Studio window's leftovers from #1639's reviews (desktop#1640): the Activity
 * section says when it has nothing to show, and a second Copy press starts the
 * "Copied" window again instead of letting the first press's clock end it.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudioView } from '../src/shared/studio'
import { settle } from './hookHarness'

let root: Root
let element: HTMLElement
type SideProps = { v: StudioView; to?: string; onTo: () => void; onJump: () => void; onAgents: () => void }
type CopyProps = { code: string }
type ActivityProps = { log: { t: number; m: string }[]; onClose: () => void }
let Side: (p: SideProps) => null
let keyInputs: (e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>) => unknown[]
let CopyBlock: (p: CopyProps) => null
let ActivitySheet: (p: ActivityProps) => null

const SIDE = '../src/renderer/src/studio/Side'
const STUDIO = '../src/renderer/src/studio/Studio'
const CUT = '../src/renderer/src/studio/Cut'

beforeEach(async () => {
  ;(window as unknown as { studio: unknown }).studio = {}
  localStorage.clear()
  element = document.createElement('div')
  document.body.append(element)
  root = createRoot(element)
  Side = ((await import(/* @vite-ignore */ SIDE)) as { Side: typeof Side }).Side
  keyInputs = ((await import(/* @vite-ignore */ SIDE)) as { keyInputs: typeof keyInputs }).keyInputs
  CopyBlock = ((await import(/* @vite-ignore */ STUDIO)) as { CopyBlock: typeof CopyBlock }).CopyBlock
  ActivitySheet = ((await import(/* @vite-ignore */ STUDIO)) as { ActivitySheet: typeof ActivitySheet }).ActivitySheet
})

afterEach(() => {
  act(() => root.unmount())
  element.remove()
  vi.useRealTimers()
})

/** A production with nothing yet: no changes, no agents, no notes, no shelf, the log it is given. */
const view = (log: { t: number; m: string }[]): StudioView =>
  ({
    id: 'p1',
    title: 'Opening',
    folder: '/films/opening',
    sceneUrl: '',
    page: '',
    stageScene: null,
    scenes: {},
    plan: { scenes: [] },
    cuts: {},
    passes: [],
    notes: [],
    changes: [],
    shelf: [],
    sources: [],
    board: [],
    idea: '',
    agents: [],
    log,
    queue: [],
    rendering: null,
    files: '',
    problem: null
  }) as unknown as StudioView

const noop = () => {}
const drawSide = (v: StudioView) => act(() => root.render(createElement(Side, { v, to: undefined, onTo: noop, onJump: noop, onAgents: noop })))

describe('the Studio window, drawn', () => {
  it('keeps Activity out of the side panel: it opens from More, and says when it has nothing yet', () => {
    drawSide(view([{ t: Date.now(), m: 'Approved the Cut' }]))
    expect(element.textContent).not.toContain('Approved the Cut')
    act(() => root.render(createElement(ActivitySheet, { log: [], onClose: noop })))
    expect(element.textContent).toContain('No activity yet.')
  })

  it('lists every Activity line, newest first, under its day', () => {
    const now = Date.now()
    act(() => root.render(createElement(ActivitySheet, { log: [{ t: now, m: 'Approved the Cut' }, { t: now - 1000, m: 'B-1 sent: 1 change' }], onClose: noop })))
    expect([...element.querySelectorAll('.log li span')].map(x => x.textContent)).toEqual(['Approved the Cut', 'B-1 sent: 1 change'])
    expect(element.querySelectorAll('.log .day')).toHaveLength(1)
  })

  it('keeps an agent’s unfinished steps in the Room between its calls, and lists each note as a thread, by its last line', () => {
    localStorage.setItem('conduit.studio.sideTab', 'room')
    const now = Date.now()
    const v = {
      ...view([]),
      agents: [
        {
          id: 'a1',
          name: 'Ana',
          kind: 'mcp',
          // more than 8 s since its last call: idle, but mid-step
          state: 'idle',
          live: true,
          why: '',
          status: 'Rendering shot 7',
          since: now - 40_000,
          steps: [
            { text: 'Read the notes', state: 'done' },
            { text: 'Render shot 7', state: 'now', progress: 0.4 },
            { text: 'Check the join', state: 'next' }
          ]
        }
      ],
      notes: [{ id: 'N-1', where: 'film', film: true, text: 'Warmer overall', created: now - 30_000, status: 'done', to: 'a1', reply: 'Warmed the grade', closed: now - 10_000, thread: [{ by: 'a1', text: 'Warmed the grade', t: now - 10_000, done: true }] }],
      rendering: { id: 's07', progress: 0.5 },
      shelf: [{ id: 'e1', slot: 'Glow', title: 'Glow', kind: 'txt', file: 'glow.txt', version: 1, by: 'Ana', created: now - 20_000, approved: false }]
    } as unknown as StudioView
    drawSide(v)
    const steps = [...element.querySelectorAll('.steps li')].map(li => [li.className, li.textContent])
    expect(steps).toEqual([
      ['done', 'Read the notes'],
      ['now', 'Render shot 7'],
      ['next', 'Check the join']
    ])
    expect(element.querySelector('.steps [role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40')
    expect(element.textContent).toContain('2 of 3')
    // a closed thread is one line, its last line in the tooltip; a click opens it whole
    const folded = element.querySelector('.feed .thread.folded') as HTMLButtonElement
    expect(folded.textContent).toContain('Warmer overall')
    expect(folded.getAttribute('aria-expanded')).toBe('false')
    expect(folded.title).toBe('Ana: Warmed the grade')
    expect(element.querySelector('.feed .thread .answer')).toBeNull()
    act(() => folded.click())
    const said = [...element.querySelectorAll('.feed .said .text')].map(x => x.textContent)
    expect(said).toEqual(['Warmer overall', 'Warmed the grade'])
    // a thread sits where its last line was said: the answer came after the shelf item, so the thread is below it
    expect(element.querySelector('.feed')!.textContent!.indexOf('Glow')).toBeLessThan(element.querySelector('.feed')!.textContent!.indexOf('Warmer overall'))
    expect([...element.querySelectorAll('.thread .st.done')].map(x => x.textContent)).toEqual(['done', 'closed it'])
    expect(element.querySelector('.thread .answer textarea')?.getAttribute('placeholder')).toBe('Answer to open it again')
    // and folds again
    act(() => (element.querySelector('.thread .fold') as HTMLButtonElement).click())
    expect(element.querySelector('.feed .thread.folded')).not.toBeNull()
    localStorage.removeItem('conduit.studio.sideTab')
  })

  it('shows a Hermes bot’s chat for the film in the Room as Conduit’s own chat page, with no box of its own', async () => {
    localStorage.setItem('conduit.studio.sideTab', 'room')
    const asked: unknown[] = []
    ;(window as unknown as { studio: unknown }).studio = {
      act: async (_id: string, a: unknown) => (asked.push(a), { ok: { url: 'file:///app/index.html#chat=x' } })
    }
    const v = { ...view([]), agents: [{ id: 'n1', name: 'Nahida', kind: 'hermes', state: 'idle', live: true, why: '' }] } as unknown as StudioView
    act(() => root.render(createElement(Side, { v, to: 'n1', onTo: noop, onJump: noop, onAgents: noop })))
    expect(element.textContent).toContain('Opening Nahida’s chat for this film…')
    await act(async () => settle())
    expect(asked).toEqual([{ op: 'chat-open', agent: 'n1' }])
    expect(element.querySelector('webview.film-chat')?.getAttribute('src')).toBe('file:///app/index.html#chat=x')
    // the chat page has its own composer: the Room's whole-film box is gone
    expect(element.querySelector('.send.talk')).toBeNull()
    localStorage.removeItem('conduit.studio.sideTab')
  })

  it('gives the docked chat a key that reached Studio while the chat had focus, and keeps it from Studio’s shortcuts', async () => {
    localStorage.setItem('conduit.studio.sideTab', 'room')
    ;(window as unknown as { studio: unknown }).studio = { act: async () => ({ ok: { url: 'file:///app/index.html#chat=x' } }) }
    const v = { ...view([]), agents: [{ id: 'n1', name: 'Nahida', kind: 'hermes', state: 'idle', live: true, why: '', chat: 'film-1' }] } as unknown as StudioView
    act(() => root.render(createElement(Side, { v, to: 'n1', onTo: noop, onJump: noop, onAgents: noop })))
    await act(async () => settle())
    const frame = element.querySelector('webview.film-chat') as HTMLElement & { sendInputEvent?: unknown }
    const sent: unknown[] = []
    const moves: string[] = []
    frame.tabIndex = 0
    frame.sendInputEvent = (input: unknown) => sent.push(input)
    frame.addEventListener('blur', () => moves.push('blur'))
    frame.addEventListener('focus', () => moves.push('focus'))
    const studioSaw: string[] = []
    const shortcut = (e: KeyboardEvent) => studioSaw.push(e.key)
    addEventListener('keydown', shortcut)
    // the chat doesn't have focus: Studio's shortcuts get the key
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }))
    expect(studioSaw).toEqual(['h'])
    expect(sent).toEqual([])
    // it has focus, yet the key reached Studio's body: the frame takes the keyboard back and gets the key
    frame.focus()
    moves.length = 0
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', shiftKey: true, bubbles: true, cancelable: true }))
    expect(studioSaw).toEqual(['h'])
    expect(moves).toEqual(['blur', 'focus'])
    expect(sent).toEqual([
      { type: 'keyDown', keyCode: 'h', modifiers: ['shift'] },
      { type: 'char', keyCode: 'h', modifiers: ['shift'] },
      { type: 'keyUp', keyCode: 'h', modifiers: ['shift'] }
    ])
    removeEventListener('keydown', shortcut)
    localStorage.removeItem('conduit.studio.sideTab')
  })

  it('keeps the shelf and other agents’ whole-film threads under a bot’s film chat, and says when the chat can’t load', async () => {
    localStorage.setItem('conduit.studio.sideTab', 'room')
    ;(window as unknown as { studio: unknown }).studio = { act: async () => ({ ok: { url: 'file:///app/index.html#chat=x' } }) }
    const now = Date.now()
    const v = {
      ...view([]),
      agents: [
        { id: 'n1', name: 'Nahida', kind: 'hermes', state: 'idle', live: true, why: '', chat: 'film-1' },
        { id: 'c1', name: 'Codex', kind: 'codex', state: 'idle', live: true, why: '' }
      ],
      notes: [{ id: 'N-1', where: 'film', film: true, text: 'Tighter pacing', created: now - 30_000, status: 'open', to: 'c1' }],
      shelf: [{ id: 'e1', slot: 'Glow', title: 'Glow', kind: 'txt', file: 'glow.txt', version: 1, by: 'Codex', created: now - 20_000, approved: false }]
    } as unknown as StudioView
    act(() => root.render(createElement(Side, { v, to: 'n1', onTo: noop, onJump: noop, onAgents: noop })))
    await act(async () => settle())
    const also = element.querySelector('details.room-also')!
    expect(also.querySelector('summary')?.textContent).toBe('Also in this film · 2')
    expect(also.textContent).toContain('Glow')
    expect(also.textContent).toContain('Tighter pacing')
    // the page failing to load (Conduit left that dashboard) shows why, with Try again
    act(() => {
      element.querySelector('webview.film-chat')!.dispatchEvent(Object.assign(new Event('did-fail-load'), { errorCode: -102, isMainFrame: true }))
    })
    expect(element.querySelector('webview.film-chat')).toBeNull()
    expect(element.textContent).toContain('Nahida’s chat didn’t open.')
    expect(element.querySelector('.film-chat.waiting button')?.textContent).toBe('Try again')
    localStorage.removeItem('conduit.studio.sideTab')
  })

  it('hands a key to the docked chat by Electron’s names: Enter and arrows as keys, a letter with its character, a shortcut without one', () => {
    const k = (key: string, o: Partial<KeyboardEvent> = {}) => keyInputs({ key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...o })
    expect(k('Enter')).toEqual([{ type: 'keyDown', keyCode: 'Enter' }, { type: 'keyUp', keyCode: 'Enter' }])
    expect(k('ArrowLeft')).toEqual([{ type: 'keyDown', keyCode: 'Left' }, { type: 'keyUp', keyCode: 'Left' }])
    expect(k(' ')).toEqual([{ type: 'keyDown', keyCode: 'Space' }, { type: 'char', keyCode: ' ' }, { type: 'keyUp', keyCode: 'Space' }])
    expect(k('v', { ctrlKey: true })).toEqual([{ type: 'keyDown', keyCode: 'v', modifiers: ['control'] }, { type: 'keyUp', keyCode: 'v', modifiers: ['control'] }])
  })

  it('lets the side panel take 300 px up to 60% of the window, at most 960 px', async () => {
    const { sideWidth } = (await import(/* @vite-ignore */ SIDE)) as { sideWidth: (w: number, win: number) => number }
    expect(sideWidth(200, 1440)).toBe(300)
    expect(sideWidth(500, 1440)).toBe(500)
    expect(sideWidth(1200, 1440)).toBe(864)
    expect(sideWidth(1500, 2560)).toBe(960)
    // a window too narrow for 60% to reach 300 still leaves the panel 300
    expect(sideWidth(400, 400)).toBe(300)
  })

  it('asks to answer the agent, not to open it again, under a suggestion still being decided', () => {
    // a suggestion is a thread under Your changes, with the notes pinned to a place
    localStorage.setItem('conduit.studio.sideTab', 'changes')
    const now = Date.now()
    const v = {
      ...view([]),
      agents: [{ id: 'a1', name: 'Ana', kind: 'mcp', state: 'idle', live: true, why: '' }],
      notes: [{ id: 'N-1', where: 'film', film: true, by: 'a1', to: 'a1', text: 'Shorter opening?', created: now - 5000, status: 'done', suggest: { state: 'open' } }]
    } as unknown as StudioView
    drawSide(v)
    // it doesn't fold: it waits for the person
    expect(element.querySelector('.thread.folded')).toBeNull()
    expect(element.querySelector('.thread .answer textarea')?.getAttribute('placeholder')).toBe('Answer Ana')
    // and the tab says something waits on the person
    expect(element.querySelector('.side-tabs .answer-dot')).not.toBeNull()
    localStorage.removeItem('conduit.studio.sideTab')
  })

  it('says what changed going from a batch’s before to its after, the way the person reads it', async () => {
    const { Differences } = (await import(/* @vite-ignore */ CUT)) as { Differences: (p: Record<string, unknown>) => null }
    const it2 = (id: string, out: number) => ({ id, hash: id, version: 1, in: 0, out, xfadeIn: 0 })
    // the before (shown) holds shot 2 for 60 frames; the after holds it for 30 and drops shot 3
    const before = { fps: 30, starts: [0, 30, 90], items: [it2('a', 30), it2('b', 60), it2('c', 30)] }
    const after = { fps: 30, starts: [0, 30], items: [it2('a', 30), it2('b', 30)] }
    const v = { scenes: {} } as unknown as StudioView
    const draw = (older: boolean) => act(() => root.render(createElement(Differences, { v, a: before, b: after, aName: 'Before B-1', bName: 'After B-1', older, onSeek: () => {} })))
    draw(true)
    expect(element.textContent).toContain('What changed from Before B-1 to After B-1')
    expect(element.textContent).toContain('Shot 2 is 1 s shorter')
    expect(element.textContent).toContain('Shot 3 is taken out')
    // two cuts with no order between them keep the plain comparison
    draw(false)
    expect(element.textContent).toContain('Shot 2 held 1 s longer')
  })

  it('starts the Copied window again on a second press, not on the first press’s clock', async () => {
    vi.useFakeTimers()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true })
    act(() => root.render(createElement(CopyBlock, { code: 'x' })))
    const button = () => element.querySelector('button')!

    await act(async () => button().click())
    await settle()
    expect(button().textContent).toBe('Copied')

    // a second press 1 s in: without a restart, the first press's 1.5 s would end the label at 1.5 s
    act(() => vi.advanceTimersByTime(1000))
    await act(async () => button().click())
    await settle()
    act(() => vi.advanceTimersByTime(1000))
    expect(button().textContent).toBe('Copied')

    // 1.6 s after the second press the window has run out
    act(() => vi.advanceTimersByTime(600))
    expect(button().textContent).toBe('Copy')
  })
})
