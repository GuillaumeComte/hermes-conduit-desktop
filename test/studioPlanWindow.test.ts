// @vitest-environment happy-dom
/**
 * The Plan tab, drawn: Start here shows where the film stands (filled in by Studio) above the page, a page edits as
 * Markdown and saves against the text it started from, a save refused because the page changed keeps the words, and
 * an earlier version can come back.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StudioView } from '../src/shared/studio'

let root: Root
let el: HTMLElement
let acts: { op: string; [k: string]: unknown }[]
let answer: (a: { op: string }) => { ok?: unknown; error?: string }
const PLAN = '../src/renderer/src/studio/Plan'
const { Plan } = (await import(/* @vite-ignore */ PLAN)) as {
  Plan: (p: { v: StudioView; to?: string; focus?: { seq: number; beat: string } | null; onFocused?: () => void; onScene: (s: string) => void }) => null
}

beforeEach(() => {
  acts = []
  answer = () => ({ ok: true })
  ;(window as unknown as { studio: unknown }).studio = {
    act: async (_id: string, a: { op: string }) => (acts.push(a), answer(a))
  }
  el = document.createElement('div')
  document.body.append(el)
  root = createRoot(el)
})
afterEach(() => {
  act(() => root.unmount())
  el.remove()
})

const view = (o: Partial<StudioView> = {}): StudioView =>
  ({
    id: 'p1',
    title: 'Anime',
    folder: '/films/anime',
    scenes: {},
    plan: { scenes: [] },
    cuts: {},
    passes: [],
    notes: [],
    changes: [],
    shelf: [],
    needs: [],
    board: [],
    idea: '',
    agents: [{ id: 'hermes-nahida', name: 'Nahida', kind: 'hermes', state: 'idle', live: true, why: '' }],
    pages: [{ name: 'Start here', text: '# Beyond the Afterglow\n\nCuts land on the beat.', edited: 1, by: 'Nahida', versions: [{ at: 20, by: 'Nahida' }, { at: 10, by: 'you' }] }],
    facts: ['The Working Cut has 57 shots.'],
    queue: [],
    rendering: null,
    ...o
  }) as unknown as StudioView

const flush = () => act(async () => await new Promise(r => setTimeout(r, 0)))
const button = (text: string) => [...el.querySelectorAll('button')].find(b => b.textContent === text)!
const draw = (v: StudioView) => act(() => root.render(createElement(Plan, { v, to: 'hermes-nahida', onScene: () => {} })))

describe('the Plan tab', () => {
  it('opens on Start here with where the film stands above the page', () => {
    draw(view())
    expect(el.querySelector('.pg-facts')?.textContent).toContain('The Working Cut has 57 shots.')
    expect(el.querySelector('.pg-facts')?.textContent).toContain('filled in by Studio')
    expect(el.querySelector('.pg-text h1')?.textContent).toBe('Beyond the Afterglow')
    // the starters not written yet say so in the list
    expect(button('Scriptnot written')).toBeTruthy()
  })

  it('saves an edit against the text it started from, and keeps the words when the page changed meanwhile', async () => {
    draw(view())
    act(() => button('Edit').click())
    const box = el.querySelector('textarea')!
    expect(box.value).toBe('# Beyond the Afterglow\n\nCuts land on the beat.')
    answer = a => (a.op === 'page-save' ? { error: 'This page changed while you were editing it.' } : { ok: true })
    act(() => button('Save').click())
    await flush()
    expect(acts.at(-1)).toMatchObject({ op: 'page-save', name: 'Start here', base: '# Beyond the Afterglow\n\nCuts land on the beat.' })
    expect(el.querySelector('.pg-error')?.textContent).toContain('Your words are still here')
    expect(el.querySelector('textarea')).not.toBeNull()
  })

  it('shows an earlier version and brings it back', async () => {
    draw(view())
    answer = a => (a.op === 'page-version' ? { ok: '# Old' } : { ok: true })
    act(() => button('Versions').click())
    const older = [...el.querySelectorAll('.pg-versions button')][1] as HTMLButtonElement
    act(() => older.click())
    await flush()
    expect(el.querySelector('.pg-text h1')?.textContent).toBe('Old')
    act(() => button('Bring this version back').click())
    await flush()
    expect(acts.at(-1)).toEqual({ op: 'page-restore', name: 'Start here', at: 10 })
  })

  it('asks the agent to write a page that isn’t written yet, as a note on the whole film', async () => {
    draw(view())
    act(() => button('Scriptnot written').click())
    expect(el.querySelector('.pg-empty')?.textContent).toContain('lyrics with their times')
    act(() => button('Ask Nahida to write it').click())
    await flush()
    expect(acts.at(-1)).toMatchObject({ op: 'change', where: 'film', now: true, to: 'hermes-nahida' })
    expect(String(acts.at(-1)!.text)).toContain('Script page of the Plan')
  })

  it('makes a new page by its name, refusing one that can’t be a file name', () => {
    draw(view())
    act(() => button('+ New page').click())
    const input = el.querySelector('.pl-new input') as HTMLInputElement
    const type = (value: string) =>
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        set.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    type('a/b')
    expect(el.querySelector('.pl-error')).not.toBeNull()
    type('Song timing')
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(el.querySelector('.pg-head h1')?.textContent).toBe('Song timing')
  })
  it('opens on the shot list for a followed beat note once, and says so, so the next visit opens on Start here', () => {
    let done = 0
    const v = view({ board: [{ id: 'open', title: 'Open' }] } as Partial<StudioView>)
    act(() => root.render(createElement(Plan, { v, focus: { seq: 1, beat: 'open' }, onFocused: () => done++, onScene: () => {} })))
    expect(done).toBe(1)
    expect(el.querySelector('.pg-facts')).toBeNull()
    // Studio clears the focus when told; a later visit (a fresh Plan) opens where it always does
    act(() => root.unmount())
    root = createRoot(el)
    act(() => root.render(createElement(Plan, { v, focus: null, onFocused: () => done++, onScene: () => {} })))
    expect(done).toBe(1)
    expect(el.querySelector('.pg-facts')).not.toBeNull()
  })
})
