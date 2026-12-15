import { describe, expect, it } from 'vitest'
import { anchoredBounds, droppedBounds, inside, keptOn, keptPetsOut, petWindowHash, petWindowProfile, popsOut } from '../src/shared/petWindows'
import { petsOutList } from '../src/renderer/src/state/petsOutList'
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
