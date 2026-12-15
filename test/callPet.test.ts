import { describe, expect, it } from 'vitest'
import { callPetState } from '../src/renderer/src/state/callLevel'

describe('the bot’s pet on a call', () => {
  it('waits while the call listens, reviews while it thinks, waves while it speaks, runs while it connects', () => {
    expect(callPetState('listening')).toBe('waiting')
    expect(callPetState('hearing')).toBe('review')
    expect(callPetState('thinking')).toBe('review')
    expect(callPetState('speaking')).toBe('wave')
    expect(callPetState('starting')).toBe('run')
    expect(callPetState('reconnecting')).toBe('run')
  })

  it('rests while muted, ready or ending, and droops when the call fails', () => {
    expect(callPetState('listening', true)).toBe('idle')
    expect(callPetState('muted')).toBe('idle')
    expect(callPetState('ready')).toBe('idle')
    expect(callPetState('ending')).toBe('idle')
    expect(callPetState('failed', true)).toBe('failed')
  })
})
