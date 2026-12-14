import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { actOn, NOT_HERE } from '../src/main/studio/acts'
import { Films, folderNameOf, KEEP_FILMS } from '../src/main/studio/films'
import type { Production } from '../src/main/studio/production'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'studio-films-'))
  dirs.push(d)
  return d
}

/** A production as Films needs it: an id, a folder and a title. */
function fake(folder: string): Production {
  mkdirSync(join(folder, '.conduit-studio'), { recursive: true })
  const p = { id: `id-${folder.split(/[\\/]/).pop()}`, folder, title: 'Untitled', closed: false, configure: (c: { title?: string }) => { if (c.title) p.title = c.title }, close: () => { p.closed = true } }
  return p as unknown as Production
}

describe('Films', () => {
  it('brings up the films opened lately one a tick, skipping one forgotten meanwhile, until told to stop', async () => {
    const root = tmp()
    const films = new Films({ registryFile: () => join(root, 'registry.json'), home: () => join(root, 'home'), create: fake })
    const a = films.openFolder(join(root, 'a'))
    films.openFolder(join(root, 'b'))
    films.openFolder(join(root, 'c'))
    films.closeAll()
    const up: string[] = []
    films.catchUp(id => {
      up.push(id)
      // forgotten while the first went up: it stays closed
      if (up.length === 1) films.forget('id-b')
    }, () => true)
    await new Promise(r => setTimeout(r, 30))
    expect(up).toEqual(['id-c', a.id])
    expect(films.open.has('id-b')).toBe(false)
    const again: string[] = []
    let still = true
    films.catchUp(id => {
      again.push(id)
      still = false
    }, () => still)
    await new Promise(r => setTimeout(r, 30))
    expect(again).toHaveLength(1)
  })

  it('keeps Home’s list newest first, opens a film once, and starts an agent’s film in a folder of its own', () => {
    const root = tmp()
    const opened: [string, boolean][] = []
    const films = new Films({ registryFile: () => join(root, 'data', 'registry.json'), home: () => join(root, 'home'), create: fake, opened: (p, keep) => opened.push([p.id, keep]) })
    const a = films.openFolder(join(root, 'a'))
    expect(films.openFolder(join(root, 'a'))).toBe(a)
    films.openFolder(join(root, 'b'), false)
    // a catch-up open leaves Home's list alone
    expect(films.list().map(e => e.folder)).toEqual([join(root, 'a')])
    expect(opened).toEqual([[a.id, true], ['id-b', false]])
    const s = films.startRemote('Vending: machine duel?')
    expect(s.folder).toBe(join(root, 'home', 'Vending machine duel'))
    expect(s.title).toBe('Vending: machine duel?')
    expect(films.startRemote('Vending: machine duel?').folder).toBe(join(root, 'home', 'Vending machine duel 2'))
    expect(films.lastUsed).not.toBe(a.id)
    expect(films.byTitle(' vending: MACHINE duel? ')?.folder).toBe(s.folder)
    // forgotten: closed and out of the list, its folder left
    const gone = films.forget(a.id)
    expect(gone.map(e => e.id)).toEqual([a.id])
    expect((a as unknown as { closed: boolean }).closed).toBe(true)
    expect(films.list().some(e => e.id === a.id)).toBe(false)
    expect(films.byId(a.id)).toBeUndefined()
  })

  it('on the Hermes host keeps every film in its list and brings every one back, however many or old', async () => {
    const root = tmp()
    const films = new Films({ registryFile: () => join(root, 'registry.json'), home: () => join(root, 'home'), create: fake, keepAll: true })
    for (let i = 0; i < KEEP_FILMS + 3; i++) films.openFolder(join(root, `f${i}`))
    expect(films.list()).toHaveLength(KEEP_FILMS + 3)
    // one opened long ago comes back too: a returning bot finds its film only among the open ones
    films.write(films.list().map(e => (e.id === 'id-f0' ? { ...e, opened: 1 } : e)))
    films.closeAll()
    const up: string[] = []
    films.catchUp(id => up.push(id), () => true)
    await new Promise(r => setTimeout(r, 200))
    expect(up).toHaveLength(KEEP_FILMS + 3)
    expect(up.at(-1)).toBe('id-f0')
  })

  it('names a folder after a title without what folders can’t hold', () => {
    expect(folderNameOf('  a/b\\c:*?  ')).toBe('a b c')
    expect(folderNameOf('...')).toBe('Production')
    expect(folderNameOf('x'.repeat(200))).toHaveLength(80)
    expect(KEEP_FILMS).toBeGreaterThan(5)
  })
})

describe('actOn', () => {
  it('leaves what needs the window to the window', async () => {
    const p = {} as Production
    expect(await actOn(p, { op: 'reveal' })).toBe(NOT_HERE)
    expect(await actOn(p, { op: 'codex-start' })).toBe(NOT_HERE)
    // the person's own files are the window's to pick, and actOn's once they have paths
    expect(await actOn(p, { op: 'add-own' })).toBe(NOT_HERE)
  })

  it('tells what follows an approved cut and a forgotten agent', async () => {
    const said: string[] = []
    const p = { approveCut: () => 3, forget: (id: string) => said.push(`forget ${id}`), configure: () => true } as unknown as Production
    await actOn(p, { op: 'approve-cut', key: 'k1' }, { cutApproved: (_p, key, n) => said.push(`approved ${key} ${n}`) })
    await actOn(p, { op: 'forget-agent', agent: 'cx' }, { agentForgotten: (_p, id) => said.push(`stop ${id}`) })
    await actOn(p, { op: 'configure', title: 'New' }, { retitled: () => said.push('retitled') })
    expect(said).toEqual(['approved k1 3', 'stop cx', 'forget cx', 'retitled'])
  })
})
