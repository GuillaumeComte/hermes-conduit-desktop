import { describe, expect, it } from 'vitest'
import { drivenTabId, tabBeneath } from '../src/main/sharedBrowserBot'
import { botElsewhere } from '../src/renderer/src/state/sharedBrowser'

// desktop#1928: the user can look at another tab while the bot works, and the bot keeps to its own.
const tabs = [
  { id: 'a', url: 'https://example.com/' },
  { id: 'b', url: 'https://bank.example/' },
  { id: 'blank', url: '' },
]

describe("the bot's own tab (#1928)", () => {
  it('stays the bot’s while it works, whichever tab the user looks at', () => {
    expect(drivenTabId(tabs, 'a', 'b', true)).toBe('b')
    expect(tabBeneath(tabs, 'a', 'b', true)).toBe('b')
  })

  it('is the tab on screen when the bot is not working, has no tab of its own, or works on screen', () => {
    expect(drivenTabId(tabs, 'a', 'b', false)).toBe('a')
    expect(drivenTabId(tabs, 'a', null, true)).toBe('a')
    expect(tabBeneath(tabs, 'b', 'b', true)).toBeNull()
    expect(tabBeneath(tabs, 'a', 'b', false)).toBeNull()
  })

  it('falls back to the tab on screen once the bot’s tab is closed or blank', () => {
    expect(drivenTabId(tabs, 'a', 'gone', true)).toBe('a')
    expect(drivenTabId(tabs, 'a', 'blank', true)).toBe('a')
    expect(tabBeneath(tabs, 'a', 'gone', true)).toBeNull()
  })

  it('shows the bar’s “another tab” line only while the bot works away from the tab on screen', () => {
    expect(botElsewhere({ working: true, botTabId: 'b', activeId: 'a' })).toBe('b')
    expect(botElsewhere({ working: true, botTabId: 'a', activeId: 'a' })).toBeNull()
    expect(botElsewhere({ working: false, botTabId: 'b', activeId: 'a' })).toBeNull()
    expect(botElsewhere({ working: true, activeId: 'a' })).toBeNull()
    expect(botElsewhere(null)).toBeNull()
  })
})
