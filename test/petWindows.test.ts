import { describe, expect, it } from 'vitest'
import { anchoredBounds, droppedBounds, inside, keptOn, keptPetsOut, petWindowHash, petWindowProfile, popsOut } from '../src/shared/petWindows'
import { petsOutList, petsOutOn } from '../src/renderer/src/state/petsOutList'
import { aimedPlace } from '../src/renderer/src/state/quickAskPlace'

const area = { x: 0, y: 0, width: 1440, height: 900 }

describe('a popped-out pet’s window', () => {
  it('opens on its bot’s page, whatever its name holds', () => {
    expect(petWindowProfile(petWindowHash('Furina'))).toBe('Furina')
    expect(petWindowProfile(petWindowHash('a b/ç'))).toBe('a b/ç')
    expect(petWindowProfile('#quick')).toBeNull()
    expect(petWindowProfile('#pet=%E0%A4%A')).toBeNull()
  })

  it('keeps the pet standing still as its bubble opens above it', () => {
    const was = { x: 100, y: 500, width: 80, height: 90 }
    expect(anchoredBounds(was, { width: 220, height: 140 }, area)).toEqual({ x: 30, y: 450, width: 220, height: 140 })
  })

  it('stays on the screen', () => {
    expect(keptOn({ x: -40, y: 880, width: 80, height: 90 }, area)).toEqual({ x: 0, y: 810, width: 80, height: 90 })
    expect(droppedBounds({ x: 1430, y: 10 }, { width: 80, height: 90 }, area)).toEqual({ x: 1360, y: 0, width: 80, height: 90 })
  })

  it('goes back in when dropped over the main window', () => {
    expect(inside({ x: 10, y: 10 }, { x: 0, y: 0, width: 100, height: 100 })).toBe(true)
    expect(inside({ x: 100, y: 10 }, { x: 0, y: 0, width: 100, height: 100 })).toBe(false)
  })

  it('pops out only when let go past the window’s edge', () => {
    const view = { width: 1000, height: 700 }
    expect(popsOut({ x: 500, y: 300 }, view)).toBe(false)
    expect(popsOut({ x: 1005, y: 300 }, view)).toBe(false)
    expect(popsOut({ x: 1020, y: 300 }, view)).toBe(true)
    expect(popsOut({ x: 500, y: -20 }, view)).toBe(true)
  })

  it('keeps each bot once', () => {
    expect(keptPetsOut(['Furina', 'furina', '', 3, 'Nahida'])).toEqual(['Furina', 'Nahida'])
    expect(keptPetsOut('Furina')).toEqual([])
  })
})

describe('what each popped-out pet hears', () => {
  const bots = [
    { name: 'default', title: 'Hermes' },
    { name: 'furina', title: 'Furina' },
    { name: 'nahida', title: 'Nahida' }
  ]
  const shown = { profile: 'furina', running: true, doing: 'Thinking…', failed: false, requests: 1 }

  it('takes the chat on screen’s turn live and every other bot’s from the plugin', () => {
    const list = petsOutList({
      out: ['Furina', 'nahida'],
      bots,
      answering: new Map([['nahida', 'Running a command']]),
      waiting: [{ profile: 'nahida' }, { profile: 'nahida' }],
      shown
    })
    expect(list).toEqual([
      { profile: 'furina', botTitle: 'Furina', activity: { running: true, doing: 'Thinking…', needsYou: true, failed: false }, needs: 1 },
      { profile: 'nahida', botTitle: 'Nahida', activity: { running: true, doing: 'Running a command', needsYou: true, failed: false }, needs: 2 }
    ])
  })

  it('leaves out a bot no longer on the dashboard, and an idle bot is idle', () => {
    const list = petsOutList({ out: ['zhongli', 'default'], bots, answering: new Map(), waiting: [{}], shown })
    expect(list).toEqual([{ profile: 'default', botTitle: 'Hermes', activity: { running: false, doing: null, needsYou: true, failed: false }, needs: 1 }])
  })
})

describe('Quick Ask from a pet', () => {
  const bots = [
    { name: 'default', isDefault: true },
    { name: 'Furina', isDefault: false }
  ]

  it('asks the pet’s bot, with no project', () => {
    expect(aimedPlace({}, 'furina', bots)).toEqual({ profile: 'Furina' })
    expect(aimedPlace({ profile: 'Furina', folder: '/x' }, 'default', bots)).toEqual({})
  })

  it('changes nothing when it already asks that bot', () => {
    expect(aimedPlace({ profile: 'Furina', folder: '/x' }, 'furina', bots)).toBeNull()
    expect(aimedPlace({}, 'default', bots)).toBeNull()
  })
})

describe('what a bot says through its pet', () => {
  it('lasts as long as the bot asked, from when it was first read here', async () => {
    const { saidLine, petSaidPath } = await import('../src/renderer/src/state/petSaid')
    expect(saidLine({ said: { id: 'a', text: ' On it ', tone: 'wait', at: 5000, until: 5020 } }, 1000)).toEqual({ id: 'a', text: 'On it', tone: 'wait', until: 21000 })
    expect(saidLine({ said: { id: 'a', text: 'Hi', tone: 'loud', at: 0, until: 1000 } }, 0)).toEqual({ id: 'a', text: 'Hi', until: 120000 })
    expect(saidLine({ said: null }, 0)).toBeNull()
    expect(saidLine({ said: { id: 'a', text: '', at: 0, until: 10 } }, 0)).toBeNull()
    expect(saidLine({ said: { id: 'a', text: 'x', at: 10, until: 10 } }, 0)).toBeNull()
    expect(petSaidPath('default')).toBe('/api/plugins/conduit_push/pet-said')
    expect(petSaidPath('Furina Bot')).toBe('/api/plugins/conduit_push/pet-said?profile=Furina%20Bot')
    // Cut by characters, so an emoji at the end stays whole, one of several code points too.
    const long = 'a'.repeat(139) + '🐼🐼'
    expect(saidLine({ said: { id: 'a', text: long, at: 0, until: 10 } }, 0)?.text).toBe('a'.repeat(139) + '🐼')
    const family = 'a'.repeat(139) + '👨‍👩‍👧👍🏻'
    expect(saidLine({ said: { id: 'a', text: family, at: 0, until: 10 } }, 0)?.text).toBe('a'.repeat(139) + '👨‍👩‍👧')
  })

  it('asks each bot once, by the name as it spells it', async () => {
    const { petSaidAsks } = await import('../src/renderer/src/state/petSaid')
    expect(petSaidAsks(['Furina Bot', 'furina bot', '', 'Zhongli'])).toEqual([
      ['default', 'default'],
      ['furina bot', 'Furina Bot'],
      ['zhongli', 'Zhongli']
    ])
  })

  it('asks only for the pets out whose bots are on the dashboard on screen', () => {
    expect(petsOutOn(['Furina', 'zhongli', 'default'], [{ name: 'furina' }, { name: '' }])).toEqual(['furina', 'default'])
    expect(petsOutOn(['furina'], null)).toEqual([])
  })

  it('reaches a popped-out pet', () => {
    const said = new Map([['furina', { id: 'a', text: 'On it', until: 10 }]])
    const [pet] = petsOutList({
      out: ['furina'],
      bots: [{ name: 'Furina', title: 'Furina' }],
      answering: new Map(),
      waiting: [],
      shown: { profile: 'default', running: false, doing: null, failed: false, requests: 0 },
      said
    })
    expect(pet!.said).toEqual({ id: 'a', text: 'On it', until: 10 })
  })
})
