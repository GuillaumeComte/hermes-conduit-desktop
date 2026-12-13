import { describe, expect, it } from 'vitest'
import { loadNotificationSound, notificationSoundFile, saveNotificationSound, withNotificationSound } from '../src/renderer/src/state/notificationSound'

function memory() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key)
  }
}

describe('notification sound', () => {
  it('is the system’s own until a tone is picked, and forgets one it doesn’t know', () => {
    const storage = memory()
    expect(loadNotificationSound(storage)).toBe('system')
    saveNotificationSound('lantern', storage)
    expect(loadNotificationSound(storage)).toBe('lantern')
    saveNotificationSound('system', storage)
    expect(loadNotificationSound(storage)).toBe('system')
    storage.setItem('conduit.notificationSound', 'gong')
    expect(loadNotificationSound(storage)).toBe('system')
  })

  it('silences the system’s sound only when Conduit plays its own, and keeps a silent notification silent', () => {
    expect(withNotificationSound({ body: 'b', silent: false }, 'system')).toEqual({ options: { body: 'b', silent: false }, plays: null })
    expect(withNotificationSound({ body: 'b', silent: false }, 'orbit')).toEqual({ options: { body: 'b', silent: true }, plays: 'orbit' })
    expect(withNotificationSound({ body: 'b' }, 'chime')).toEqual({ options: { body: 'b', silent: true }, plays: 'chime' })
    expect(withNotificationSound({ body: 'b', silent: true }, 'chime')).toEqual({ options: { body: 'b', silent: true }, plays: null })
  })

  it('has the phone’s six tones as files', () => {
    expect(notificationSoundFile('system')).toBeNull()
    for (const sound of ['chime', 'lantern', 'ripple', 'signal', 'beacon', 'orbit'] as const) {
      expect(notificationSoundFile(sound)).toMatch(new RegExp(`notification-${sound}`))
    }
  })
})
