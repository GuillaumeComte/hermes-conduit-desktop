/**
 * The delegate agents a chat started (`delegate_task`), after the phone's:
 * Hermes runs them in the background and starts the chat's next turn with
 * their results. Their `subagent.*` events build a card each, and
 * `subagent.list` gives the ones still running to a chat opened or
 * reconnected while they work. Steer, Stop and the live tail act on one.
 */
import { t } from '../../../shared/i18n'

export type AgentStatus = 'queued' | 'running' | 'completed' | 'failed' | 'interrupted'

export interface DelegateAgent {
  id: string
  goal: string
  model?: string
  status: AgentStatus
  tool?: string
  summary?: string
  /** The newest line it reported. */
  line?: string
  /** Epoch ms, while it runs. */
  startedAt?: number
  durationS?: number
  updatedAt: number
}

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export const isActive = (agent: DelegateAgent) => agent.status === 'queued' || agent.status === 'running'

function statusFrom(named: string, eventType: string): AgentStatus {
  const value = named.toLowerCase()
  if (value === 'error' || value === 'timeout' || value === 'failed') return 'failed'
  if (value === 'pending' || value === 'queued') return 'queued'
  if (['cancelled', 'canceled', 'stopped', 'interrupted'].includes(value)) return 'interrupted'
  if (value === 'completed' || value === 'running') return value
  if (eventType.includes('fail')) return 'failed'
  if (eventType.includes('interrupt')) return 'interrupted'
  if (eventType.includes('complete') || eventType.includes('finish')) return 'completed'
  if (eventType.includes('spawn')) return 'queued'
  return 'running'
}

/** One `subagent.*` event as the card it updates. Hermes names the agent `subagent_id`; older emitters by goal and slot. */
export function agentFromEvent(eventType: string, payload: unknown, sessionId: string, now = Date.now()): DelegateAgent | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Row
  const goal = str(p.goal) || str(p.task)
  const index = num(p.task_index) ?? 0
  const delegation = str(p.delegation_id)
  const id = str(p.subagent_id) || str(p.id) || str(p.agent_id) || (delegation ? `${sessionId}/${delegation}#${index}` : `${sessionId}/#${index}:${goal}`)
  const status = statusFrom(str(p.status), eventType)
  const line = str(p.text) || str(p.message) || str(p.summary)
  const duration = num(p.duration_seconds)
  return {
    id,
    goal,
    model: str(p.model) || undefined,
    status,
    tool: str(p.tool_name) || str(p.tool) || str(p.current_tool) || undefined,
    summary: str(p.summary) || undefined,
    line: line || undefined,
    startedAt: status === 'running' ? now : undefined,
    durationS: !isActive({ status } as DelegateAgent) && duration !== undefined && duration >= 0 ? duration : undefined,
    updatedAt: now
  }
}

/** `subagent.list`: the agents Hermes still has for the session; null when the answer can't be trusted. */
export function parseRoster(raw: unknown, now = Date.now()): DelegateAgent[] | null {
  const rows = (raw as Row | null)?.subagents
  if (!Array.isArray(rows)) return null
  const agents: DelegateAgent[] = []
  for (const r of rows) {
    const row = r && typeof r === 'object' ? (r as Row) : null
    const id = str(row?.subagent_id)
    // A row without an id could be any running agent: trust none of it.
    if (!row || !id) return null
    const status = statusFrom(str(row.status) || 'running', '')
    const started = num(row.started_at)
    agents.push({
      id,
      goal: str(row.goal),
      model: str(row.model) || undefined,
      status,
      tool: str(row.last_tool) || undefined,
      startedAt: isActive({ status } as DelegateAgent) && started && started > 0 ? started * 1000 : undefined,
      updatedAt: now
    })
  }
  return agents
}

/** A card updated by a newer report: what it says now, keeping what it said before when it says nothing. */
export function merged(previous: DelegateAgent | undefined, next: DelegateAgent): DelegateAgent {
  if (!previous) return next
  // An ended card never starts again from a late progress frame.
  const status = !isActive(previous) && isActive(next) ? previous.status : next.status
  return {
    ...previous,
    goal: next.goal || previous.goal,
    model: next.model ?? previous.model,
    status,
    tool: isActive({ status } as DelegateAgent) ? (next.tool ?? previous.tool) : undefined,
    summary: next.summary ?? previous.summary,
    line: next.line ?? previous.line,
    startedAt: previous.startedAt ?? next.startedAt,
    durationS: next.durationS ?? previous.durationS,
    updatedAt: next.updatedAt
  }
}

/** The roster read again: its agents, and a card it no longer lists that was still running is taken as ended. */
export function withRoster(cards: DelegateAgent[], roster: DelegateAgent[]): DelegateAgent[] {
  const listed = new Map(roster.map(agent => [agent.id, agent]))
  const out = cards.map(card => {
    const row = listed.get(card.id)
    if (row) {
      listed.delete(card.id)
      return merged(card, row)
    }
    return isActive(card) ? { ...card, status: 'completed' as const, tool: undefined } : card
  })
  return [...out, ...listed.values()]
}

export function statusTitle(status: AgentStatus): string {
  switch (status) {
    case 'queued':
      return t('Queued')
    case 'running':
      return t('Running')
    case 'completed':
      return t('Done')
    case 'failed':
      return t('Failed')
    default:
      return t('Stopped')
  }
}

/** "1m 05s", "42s". */
export function elapsed(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/**
 * A failed roster read worth one more try: Hermes' bare handler errors (`-32000` from the legacy dispatcher,
 * `-32603` from the WebSocket one) with no structured reason, as the phone retries them. A refusal isn't.
 */
export function isBareHandlerError(e: unknown): boolean {
  const { code, reason } = (e ?? {}) as { code?: unknown; reason?: unknown }
  return !reason && (code === -32000 || code === -32603)
}

/** One piece of an agent's stored output: what it said, or a tool it ran with what the tool returned. */
export type TailEntry =
  | { kind: 'said'; key: string; text: string }
  | { kind: 'tool'; key: string; name: string; preview?: string }

/** Live output: the text, and from a stored transcript its pieces, so tool calls draw as rows (issue 4544). */
export interface AgentTail {
  text: string
  truncated: boolean
  entries?: TailEntry[]
}

/** The most of a tool's result a row opens to, as the phone keeps. */
export const TOOL_PREVIEW_CHARS = 2000

/**
 * `session.transcript` with `subagent_id` (newest rows first-page, oldest first within it) as the live tail
 * reads: what the agent said, and each tool it ran on a `›` line, with `entries` keeping each tool's
 * display-safe `context` for its row. When the page reaches the transcript's start (no `next_cursor`), its
 * first user row is the goal the card already shows; system and compaction rows are bookkeeping. Both are
 * left out. Null when Hermes has none (issue 4360).
 */
export function storedTranscriptTail(raw: unknown): AgentTail | null {
  const answer = (raw ?? {}) as Row
  if (answer.available !== true || !Array.isArray(answer.rows)) return null
  const older = typeof answer.next_cursor === 'string' && answer.next_cursor !== ''
  let skippedGoal = older
  const lines: string[] = []
  const entries: TailEntry[] = []
  answer.rows.forEach((r, index) => {
    const row = r && typeof r === 'object' ? (r as Row) : null
    if (!row || (str(row.row_kind) || 'message') !== 'message') return
    const text = str(row.text)
    const id = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : str(v))
    const key = id(row.tool_call_id) ? `call-${id(row.tool_call_id)}` : id(row.row_id) ? `row-${id(row.row_id)}` : `index-${index}`
    if (row.role === 'user' || row.role === 'assistant') {
      if (row.role === 'user' && !skippedGoal) {
        skippedGoal = true
        return
      }
      if (text) {
        lines.push(text)
        entries.push({ kind: 'said', key, text })
      }
    } else if (row.role === 'tool') {
      // An older gateway or a resume names the tool in tool_name, as the chat's own stored steps read it.
      const name = str(row.name) || str(row.tool_name)
      if (!name) return
      lines.push(`› ${name}`)
      // Kept as sent, so an indented first line opens indented; cut by code points, never inside one.
      const context = typeof row.context === 'string' ? row.context : ''
      entries.push(
        context.trim()
          ? { kind: 'tool', key, name, preview: Array.from(context).slice(0, TOOL_PREVIEW_CHARS).join('') }
          : { kind: 'tool', key, name }
      )
    }
  })
  return lines.length ? { text: lines.join('\n\n'), truncated: older, entries } : null
}

/**
 * The entries to draw as rows, or null for plain text: when no tool brought back a result there is nothing to
 * open, and the text says the same (issue 4544).
 */
export function tailRows(tail: AgentTail | null): TailEntry[] | null {
  const entries = tail?.entries
  if (!entries?.length) return null
  return entries.some(e => e.kind === 'tool' && e.preview) ? entries : null
}
