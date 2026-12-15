import { describe, expect, it } from 'vitest'
import { firstTab, keepTabs, keptTabs, launchPage, syncedTabs, withFirstTab } from '../src/renderer/src/state/launchTab'

function memory() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
}

describe('the page a launch opens on', () => {
  it('is Bots until the phone reorders its tabs', () => {
    expect(firstTab(undefined)).toBe('bots')
    expect(firstTab([])).toBe('bots')
    expect(firstTab(['chats', 'bots', 'tasks', 'settings'])).toBe('chats')
  })

  it('skips hidden tabs, but never hides Sessions or Settings', () => {
    expect(firstTab(['-bots', 'tasks', 'chats', 'settings'])).toBe('tasks')
    expect(firstTab(['-bots', '-tasks', '-chats', 'settings'])).toBe('chats')
  })

  it('opens on Pulse or Artifacts only once the layout turns it on', () => {
    expect(firstTab(['pulse', 'bots'])).toBe('pulse')
    expect(firstTab(['-pulse', 'artifacts', 'bots'])).toBe('artifacts')
  })

  it('passes over names this build doesn’t know', () => {
    expect(firstTab(['someday', 7, 'tasks'])).toBe('tasks')
  })

  it('passes over the phone’s Places and Studio tabs, which the rail holds here', () => {
    expect(firstTab(['places', 'chats', 'bots', 'settings'])).toBe('chats')
    expect(firstTab(['studio', '-bots', 'tasks', 'settings'])).toBe('tasks')
    expect(firstTab(['-places', 'bots'])).toBe('bots')
  })

  it('counts Places toward the phone’s five and never hides it', () => {
    // A list from before Places: it goes before Settings, and the last shown page makes room, as the phone reads it.
    expect(withFirstTab(['bots', 'chats', 'tasks', 'pulse', 'settings'], 'bots')).toEqual(['bots', 'chats', 'tasks', '-pulse', 'places', '-artifacts', '-inbox', '-pages', '-studio', 'settings'])
  })

  it('keeps each dashboard’s layout for its next launch', () => {
    const storage = memory()
    keepTabs('http://a', syncedTabs({ values: { 'app.tabs': { value: ['chats', 'bots'] } } }), storage)
    keepTabs('http://b', syncedTabs({ values: {} }), storage)
    expect(launchPage('http://a', storage)).toBe('chats')
    expect(launchPage('http://b', storage)).toBe('bots')
  })
})

describe('Open on, chosen on this computer', () => {
  it('moves the page first and shows it, with no phone layout to start from', () => {
    const tabs = withFirstTab(undefined, 'chats')
    expect(tabs).toEqual(['chats', 'bots', 'tasks', 'places', '-pulse', '-artifacts', '-inbox', '-pages', '-studio', 'settings'])
    expect(firstTab(tabs)).toBe('chats')
  })

  it('keeps the other tabs, hidden ones and unknown names where they were', () => {
    const tabs = withFirstTab(['bots', '-tasks', 'chats', 'future', '-pulse', 'settings', '-artifacts'], 'pulse')
    expect(tabs).toEqual(['pulse', 'bots', '-tasks', 'chats', 'future', 'settings', '-artifacts', 'places', '-inbox', '-pages', '-studio'])
    expect(firstTab(tabs)).toBe('pulse')
  })

  it('hides the last shown tab past the five the phone shows, never Sessions or Settings', () => {
    const tabs = withFirstTab(['bots', 'chats', 'tasks', 'places', 'pulse', 'settings', '-artifacts'], 'artifacts')
    expect(tabs).toEqual(['artifacts', 'bots', 'chats', '-tasks', 'places', '-pulse', '-inbox', '-pages', '-studio', 'settings'])
  })

  it('is read back for the next launch once kept', () => {
    const storage = memory()
    keepTabs('h', withFirstTab(keptTabs('h', storage), 'tasks'), storage)
    expect(launchPage('h', storage)).toBe('tasks')
    expect(keptTabs('other', storage)).toBeUndefined()
  })
})
