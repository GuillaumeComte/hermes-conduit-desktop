// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, settle } from './hookHarness'
import { useAgents } from '../src/renderer/src/state/useAgents'

type Props = { sid: string | null; running: boolean }
type Outcome = { ok: true; result: unknown } | { ok: false; error: string; code?: number; reason?: string }
let calls: string[] = []
let answer: (method: string, params: Record<string, unknown>) => Outcome

beforeEach(() => {
  vi.useFakeTimers()
  calls = []
  answer = () => ({ ok: true, result: { subagents: [] } })
  ;(window as unknown as { conduit: unknown }).conduit = {
    rpcOutcome: async (method: string, params: Record<string, unknown>) => {
      calls.push(method)
      return method === 'process.list' ? { ok: true, result: { processes: [] } } : answer(method, params)
    },
    onEvent: () => () => undefined
  }
})

afterEach(() => {
  vi.useRealTimers()
})

const roster = () => calls.filter(c => c === 'subagent.list').length
const hookFor = (props: Props) => renderHook(({ sid, running }: Props) => useAgents(sid, true, running), props)

describe('the delegate agents hook (issues 4363, 4360)', () => {
  it('tries a bare handler error once more as the chat opens, and not a refusal', async () => {
    let first = true
    answer = () => {
      if (first) {
        first = false
        return { ok: false, error: 'boom', code: -32000 }
      }
      return { ok: true, result: { subagents: [{ subagent_id: 'sa1', goal: 'Find it', status: 'running' }] } }
    }
    const hook = hookFor({ sid: 'a', running: false })
    await settle()
    expect(roster()).toBe(1)
    await vi.advanceTimersByTimeAsync(3_000)
    await settle()
    expect(roster()).toBe(2)
    expect(hook.result().agents.map(a => a.id)).toEqual(['sa1'])
    hook.unmount()

    calls = []
    answer = () => ({ ok: false, error: 'no', code: -32000, reason: 'permission_denied' })
    const refused = hookFor({ sid: 'b', running: false })
    await settle()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(roster()).toBe(1)
    refused.unmount()
  })

  it('does not retry for a hook that closed during the wait', async () => {
    answer = () => ({ ok: false, error: 'boom', code: -32603 })
    const hook = hookFor({ sid: 'a', running: false })
    await settle()
    hook.unmount()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(roster()).toBe(1)
  })

  it('reads the roster every 15 s while a turn runs with no card yet', async () => {
    const hook = hookFor({ sid: 'a', running: true })
    await settle()
    expect(roster()).toBe(1)
    answer = () => ({ ok: true, result: { subagents: [{ subagent_id: 'sa1', goal: 'Find it', status: 'running' }] } })
    await vi.advanceTimersByTimeAsync(15_000)
    await settle()
    expect(roster()).toBe(2)
    expect(hook.result().agents.map(a => a.id)).toEqual(['sa1'])
    hook.unmount()
  })

  it('says a read failed when neither tail read got an answer, and null when Hermes had none', async () => {
    const hook = hookFor({ sid: 'a', running: false })
    await settle()
    answer = method =>
      method === 'subagent.tail' ? { ok: true, result: { available: false, text: '' } } : { ok: false, error: 'method not found', code: -32601 }
    await expect(hook.result().tail('sa1')).resolves.toBeNull()
    answer = method => (method === 'subagent.list' ? { ok: true, result: { subagents: [] } } : { ok: false, error: 'offline' })
    await expect(hook.result().tail('sa1')).rejects.toThrow('offline')
    hook.unmount()
  })
})
