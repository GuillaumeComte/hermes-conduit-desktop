import { afterEach, describe, expect, it, vi } from 'vitest'
import { rpcTimeoutMs } from '../src/main/connection'
import { $petHatch, draftPet, hatchPet, hatchStageText, keepHatched, letGo, nameFromPrompt } from '../src/renderer/src/state/petHatch'
import { galleryWithout, petActions, petSmoothed, type PetGallery } from '../src/renderer/src/state/pets'

type Listener = (event: { type: string; payload?: unknown }) => void

/** A window whose gateway answers `answer(method, params)`, and whose events are sent by the test. */
function stubWindow(answer: (method: string, params: Record<string, unknown>) => unknown) {
  const listeners = new Set<Listener>()
  const calls: { method: string; params: Record<string, unknown> }[] = []
  vi.stubGlobal('window', {
    conduit: {
      rpcOutcome: async (method: string, params: Record<string, unknown>) => {
        calls.push({ method, params })
        try {
          return { ok: true, result: await answer(method, params) }
        } catch (error) {
          return {
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          }
        }
      },
      onEvent: (listener: Listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    }
  })
  return {
    calls,
    send: (type: string, payload: unknown) => listeners.forEach(l => l({ type, payload })),
    listening: () => listeners.size
  }
}

afterEach(async () => {
  vi.unstubAllGlobals()
  stubWindow(() => ({ ok: true }))
  await letGo()
  await letGo()
  vi.unstubAllGlobals()
})

describe('a new pet’s name', () => {
  it('takes the prompt’s first few words that say something, capitalised', () => {
    expect(nameFromPrompt('a cute sleepy red panda in a scarf')).toBe('Sleepy Red Panda')
    expect(nameFromPrompt('the a of')).toBe('The A Of')
    expect(nameFromPrompt('🐉!!')).toBe('Pet')
    expect(nameFromPrompt('extraordinary magnificent creature')).toBe('Extraordinary Magnificent')
  })
})

describe('what Hermes is drawing', () => {
  it('names the row and how far it got, then putting it together and saving', () => {
    expect(hatchStageText({ event: 'row', state: 'waving', done: '3', total: '9' })).toBe('Drawing waving (3 of 9)')
    expect(hatchStageText({ event: 'row', state: 'idle' })).toBe('Drawing idle')
    expect(hatchStageText({ event: 'compose' })).toBe('Putting it together')
    expect(hatchStageText({ event: 'save' })).toBe('Saving')
    expect(hatchStageText({ event: 'start' })).toBeNull()
    expect(hatchStageText(undefined)).toBeNull()
  })
})

describe('a gallery pet’s actions', () => {
  it('renames, exports and deletes only what Hermes hatched; uninstalls an installed petdex pet', () => {
    expect(
      petActions({
        slug: 'a',
        displayName: 'A',
        installed: true,
        generated: true
      })
    ).toEqual({ rename: true, exports: true, remove: 'delete' })
    expect(petActions({ slug: 'b', displayName: 'B', installed: true })).toEqual({ rename: false, exports: false, remove: 'uninstall' })
    expect(petActions({ slug: 'c', displayName: 'C', installed: false })).toEqual({ rename: false, exports: false, remove: null })
  })

  it('drops a deleted hatched pet, marks a petdex one uninstalled, and puts away the bot’s own', () => {
    const gallery: PetGallery = {
      enabled: true,
      active: 'mine',
      pets: [
        { slug: 'mine', displayName: 'Mine', installed: true, generated: true },
        { slug: 'dex', displayName: 'Dex', installed: true }
      ]
    }
    expect(galleryWithout(gallery, 'mine')).toEqual({
      enabled: false,
      active: '',
      pets: [{ slug: 'dex', displayName: 'Dex', installed: true }]
    })
    expect(galleryWithout(gallery, 'dex')).toEqual({
      enabled: true,
      active: 'mine',
      pets: [gallery.pets[0], { slug: 'dex', displayName: 'Dex', installed: false }]
    })
  })
})

describe('the waits a pet’s hatching gets', () => {
  it('outlasts Hermes’ own retries', () => {
    expect(rpcTimeoutMs('pet.generate', {})).toBe(420_000)
    expect(rpcTimeoutMs('pet.hatch', {})).toBe(3_600_000)
    expect(rpcTimeoutMs('pet.select', {})).toBe(120_000)
  })
})

describe('hatching a pet', () => {
  it('draws looks, streams them in, hatches the picked one and keeps it for the bot', async () => {
    let finishDrafts: (value: unknown) => void = () => {}
    const gateway = stubWindow((method, params) => {
      if (method === 'pet.generate') return new Promise(resolve => (finishDrafts = resolve))
      if (method === 'pet.hatch')
        return {
          ok: true,
          slug: 'sleepy-panda',
          displayName: params.name,
          pet: { enabled: true, spritesheetBase64: 'x' }
        }
      return { ok: true }
    })
    const drafting = draftPet('furina', 'a sleepy panda', null, 'Furina')
    await Promise.resolve()
    expect($petHatch.get().step).toBe('drafting')
    expect($petHatch.get().botTitle).toBe('Furina')
    gateway.send('pet.generate.progress', { token: 'tok', count: 4 })
    gateway.send('pet.generate.progress', {
      token: 'tok',
      count: 4,
      index: 1,
      dataUri: 'data:b'
    })
    gateway.send('pet.generate.progress', {
      token: 'tok',
      count: 4,
      index: 0,
      dataUri: 'data:a'
    })
    expect($petHatch.get().drafts.map(d => d.index)).toEqual([0, 1])
    expect($petHatch.get().token).toBe('tok')
    finishDrafts({
      ok: true,
      token: 'tok',
      drafts: [
        { index: 0, dataUri: 'data:a' },
        { index: 1, dataUri: 'data:b' }
      ]
    })
    await drafting
    expect($petHatch.get()).toMatchObject({
      step: 'picking',
      picked: 0,
      name: 'Sleepy Panda',
      profile: 'furina'
    })
    expect(gateway.listening()).toBe(0)

    await hatchPet()
    const hatch = gateway.calls.find(c => c.method === 'pet.hatch')!
    expect(hatch.params).toMatchObject({
      profile: 'furina',
      token: 'tok',
      index: 0,
      name: 'Sleepy Panda'
    })
    expect(typeof hatch.params.cancelToken).toBe('string')
    expect($petHatch.get()).toMatchObject({
      step: 'hatched',
      pet: { slug: 'sleepy-panda' }
    })

    await keepHatched()
    expect(gateway.calls.at(-1)).toEqual({
      method: 'pet.select',
      params: { profile: 'furina', slug: 'sleepy-panda' }
    })
    expect($petHatch.get().step).toBe('idle')
  })

  it('keeps the looks that came when stopped mid-draw, and lets a hatched pet go by deleting it', async () => {
    const gateway = stubWindow(method => {
      if (method === 'pet.generate') return new Promise(() => {})
      if (method === 'pet.hatch') return { ok: true, slug: 'kept-not', pet: { enabled: true } }
      return { ok: true }
    })
    void draftPet('furina', 'owl', null)
    await Promise.resolve()
    gateway.send('pet.generate.progress', {
      token: 'tok',
      count: 4,
      index: 2,
      dataUri: 'data:c'
    })
    await letGo()
    expect(gateway.calls.some(c => c.method === 'pet.cancel' && c.params.token === 'tok')).toBe(true)
    expect($petHatch.get()).toMatchObject({
      step: 'picking',
      picked: 2,
      name: 'Owl'
    })

    await hatchPet()
    expect($petHatch.get().step).toBe('hatched')
    await letGo()
    expect(gateway.calls.at(-1)).toEqual({
      method: 'pet.remove',
      params: { profile: 'furina', slug: 'kept-not' }
    })
    expect($petHatch.get().step).toBe('idle')
  })

  it('keeps a hatched pet that couldn’t be deleted, saying so', async () => {
    const gateway = stubWindow(method => {
      if (method === 'pet.generate') return new Promise(() => {})
      if (method === 'pet.hatch') return { ok: true, slug: 'stuck', pet: { enabled: true } }
      if (method === 'pet.remove') throw new Error('gone away')
      return { ok: true }
    })
    void draftPet('furina', 'owl', null)
    await Promise.resolve()
    gateway.send('pet.generate.progress', { token: 'tok', count: 4, index: 0, dataUri: 'data:a' })
    await letGo()
    await hatchPet()
    await letGo()
    expect($petHatch.get()).toMatchObject({ step: 'hatched', error: 'gone away', pet: { slug: 'stuck' } })
    $petHatch.set({ ...$petHatch.get(), step: 'idle' })
  })

  it('says so when Hermes can’t draw, and lets the person try again', async () => {
    stubWindow(method => {
      if (method === 'pet.generate') throw new Error('no image backend')
      return { ok: true }
    })
    await draftPet('furina', 'owl', null)
    expect($petHatch.get()).toMatchObject({
      step: 'failed',
      error: 'no image backend'
    })
  })
})

describe('a pet drawn small', () => {
  it('is smoothed only when shrunk below its frame', () => {
    expect(petSmoothed(68, 208)).toBe(true)
    expect(petSmoothed(208, 208)).toBe(false)
    expect(petSmoothed(416, 208)).toBe(false)
  })
})
