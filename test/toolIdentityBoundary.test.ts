import { describe, expect, it } from 'vitest'
import { timelineSteps } from '../src/renderer/src/state/benchTimeline'
import { applyEvent, attachBoards, emptyTranscript, missingBoards, type ToolItem } from '../src/renderer/src/state/transcript'

const start = (name: string, tool_name?: string) => applyEvent(emptyTranscript, {
  type: 'tool.start', payload: { tool_id: 'fixture', name, tool_name }
})
const complete = (name: string, args: object, result: object) => applyEvent(start(name), {
  type: 'tool.complete', payload: { tool_id: 'fixture', args, result }
})
const board = { ok: true, cards: [{ type: 'callout', callout: { text: 'Fixture card' } }] }
const file = { path: 'fictional.txt' }

describe('current tool identity is not normalized by presentation', () => {
  it('leaves a padded board name as an ordinary tool before and after completion', () => {
    expect(missingBoards(start(' conduit_show '))).toEqual([])
    expect(complete(' conduit_show ', {}, board).items[0]).toHaveProperty('board', undefined)
  })

  it('does not classify a padded file tool as an edit or surface a timeline path', () => {
    const [step] = timelineSteps(complete(' write_file ', file, { ok: true }).items)
    expect(step).toMatchObject({ kind: 'step' })
    expect(step).not.toHaveProperty('path')
  })

  it('still recognizes the canonical board name', () => {
    expect(missingBoards(start('conduit_show'))).toEqual(['fixture'])
    expect(complete('conduit_show', {}, board).items[0]).toMatchObject({ board: { cards: [expect.anything()] } })
  })

  it('still recognizes the canonical file step and path', () => {
    expect(timelineSteps(complete('write_file', file, { ok: true }).items)[0]).toMatchObject({ kind: 'edit', path: 'fictional.txt' })
  })

  it('does not use a legacy alias as the identity of a different current tool', () => {
    const state = applyEvent(start('terminal', 'conduit_show'), { type: 'tool.complete', payload: { tool_id: 'fixture', result: board } })
    expect(state.items[0]).toMatchObject({ name: 'terminal' })
    expect(state.items[0]).toHaveProperty('board', undefined)
  })

  it('does not use a legacy alias as the identity of a blank current tool', () => {
    const state = applyEvent(start('', 'write_file'), { type: 'tool.complete', payload: { tool_id: 'fixture', args: file, result: { ok: true } } })
    expect(timelineSteps(state.items)[0]).toMatchObject({ kind: 'step' })
    expect(timelineSteps(state.items)[0]).not.toHaveProperty('path')
  })
})

describe('a blank current name an older gateway named in tool_name (#1894)', () => {
  it('moves the plan for a live todo call', () => {
    const state = applyEvent(start('', 'todo'), {
      type: 'tool.complete', payload: { tool_id: 'fixture', result: '{"todos":[{"id":"1","content":"Plan","status":"pending"}]}' }
    })
    expect(state.plan?.items).toHaveLength(1)
  })

  it('keeps a show call with no card off the timeline, as a named one is', () => {
    const named = applyEvent(start('conduit_show'), { type: 'tool.complete', payload: { tool_id: 'fixture', result: { ok: true, note: 'shown' } } })
    const blank = applyEvent(start('', 'conduit_show'), { type: 'tool.complete', payload: { tool_id: 'fixture', result: { ok: true, note: 'shown' } } })
    expect(timelineSteps(named.items)).toEqual([])
    expect(timelineSteps(blank.items)).toEqual([])
  })

  it('keeps a blank-name todo off the timeline, as a named one is (#1895)', () => {
    expect(timelineSteps(start('todo').items)).toEqual([])
    expect(timelineSteps(start('', 'todo').items)).toEqual([])
  })
})

describe("Bot's Screen timeline titles", () => {
  it('names a blank tool step Tool, as the chat card does', () => {
    const [running] = timelineSteps(start(' ').items)
    expect(running).toMatchObject({ title: 'Tool…' })
    const [done] = timelineSteps(complete('', {}, { ok: true }).items)
    expect(done).toMatchObject({ title: 'Tool' })
  })
})

describe('a blank start\'s alias after a start that names the tool (#1895)', () => {
  it('is dropped, so a resent start naming tool is read as tool', () => {
    let state = start('', 'conduit_show')
    state = applyEvent(state, { type: 'tool.start', payload: { tool_id: 'fixture', name: 'tool' } })
    expect((state.items[0] as ToolItem).legacyTitleName).toBeUndefined()
    expect(missingBoards(state)).toEqual([])
  })

  it('draws the card a history read answers without a name entry', () => {
    const state = start('', 'conduit_show')
    const filled = attachBoards(state, new Map([['fixture', JSON.stringify(board)]]))
    expect((filled.items[0] as ToolItem).board?.cards).toHaveLength(1)
  })
})
