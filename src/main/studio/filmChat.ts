/**
 * A Hermes bot's chat for one film (Eric, 2026-12-12: one real chat per film, per agent, shown whole in the Room).
 *
 * The first time Studio reaches a bot about a film (a note to deliver, or the Room opening on it), it opens a new
 * chat under the bot's profile, titled "<Film> · Studio", seeded with a hidden handoff: what the chat it worked from
 * before said about the film. From then on the bot is pinned to that chat: Studio's notes go there, and the Room
 * shows it as Conduit's own chat (its messages and composer, docked in Studio's window). It is an ordinary chat of
 * the bot's (listed on the phone and in Conduit's Chats), made with no parent, so it is never a workstream and never
 * counts toward the bot's workstream limit.
 */
import { filmChatTitle, type Agent } from '../../shared/studio'
import type { HermesLink } from './hermes'

/** What a film chat needs of its production. */
export interface ChatProduction {
  id: string
  title: string
  agentById(id: string): Agent | undefined
  /** Pins the agent to its film chat (by the title it got, when it got one): Studio reaches it only there from now on. */
  pinChat(agentId: string, chat: string, home?: string, name?: string): void
  log(line: string): void
}

export interface FilmChatDeps {
  link(host: string): HermesLink | null
  /** Who directs, as the bot reads it ("Eric"; "the person directing" when unknown). */
  person?: () => string
}

interface Transcript {
  role?: string
  text?: string | null
  content?: unknown
  display_kind?: string | null
}

/** The most of the earlier chat the handoff carries. */
export const HANDOFF_CHARS = 6000

const textOf = (m: Transcript): string => (typeof m.text === 'string' ? m.text : typeof m.content === 'string' ? m.content : '').trim()

/** What a chat said about a film, for the handoff: lines naming it or Studio, and the last few, newest last, within `max` characters. */
export function handoffFrom(messages: Transcript[], title: string, max = HANDOFF_CHARS): string {
  const said = messages.filter(m => m.display_kind !== 'hidden' && (m.role === 'user' || m.role === 'assistant') && textOf(m))
  const want = title.trim().toLowerCase()
  const keep = new Set<number>()
  said.forEach((m, i) => {
    const text = textOf(m).toLowerCase()
    if ((want && text.includes(want)) || /\bstudio\b/.test(text)) keep.add(i)
  })
  for (let i = Math.max(0, said.length - 6); i < said.length; i++) keep.add(i)
  const lines: string[] = []
  let left = max
  for (const i of [...keep].sort((a, b) => b - a)) {
    const m = said[i]
    const line = `${m.role === 'user' ? 'They said' : 'You said'}: ${textOf(m).slice(0, 1200)}`
    if (line.length > left) break
    lines.unshift(line)
    left -= line.length + 1
  }
  return lines.join('\n')
}

export class FilmChats {
  /** Chats being made, so a note and the Room opening at once make one. */
  private making = new Map<string, Promise<string>>()

  constructor(private deps: FilmChatDeps) {}

  private person(): string {
    return this.deps.person?.() || 'the person directing'
  }

  private scoped(profile: string | undefined): { profile?: string } {
    return profile && profile !== 'default' ? { profile } : {}
  }

  /** The bot's film chat, made (with its handoff) the first time; `first` is a hidden turn that starts it. */
  async ensure(p: ChatProduction, a: Agent, first?: string): Promise<{ chat: string; started: boolean }> {
    if (a.chat) return { chat: a.chat, started: false }
    if (a.kind !== 'hermes' || !a.host) throw new Error('Only a Hermes bot has a film chat here.')
    const k = `${p.id}\n${a.id}`
    const making = this.making.get(k)
    if (making) return { chat: await making, started: false }
    const made = this.make(p, a, first).finally(() => this.making.delete(k))
    this.making.set(k, made)
    return { chat: await made, started: true }
  }

  private async make(p: ChatProduction, a: Agent, first?: string): Promise<string> {
    const link = a.host ? this.deps.link(a.host) : null
    if (!link?.isOpen()) throw new Error('its Hermes is not connected')
    const profile = this.scoped(a.profile)
    const home = a.sessionId
    let earlier = ''
    if (home) {
      try {
        const r = await link.rpc<{ messages?: Transcript[] }>('session.history', { session_id: home, ...profile })
        earlier = handoffFrom(Array.isArray(r?.messages) ? r.messages : [], p.title)
      } catch {
        // the old chat can't be read (gone, compacted away): the bot searches its own chats if it needs more
      }
    }
    const who = this.person()
    const handoff = [
      `[Conduit Studio] This is your chat for the film "${p.title}" in Conduit Studio. ${who.charAt(0).toUpperCase() + who.slice(1)} talks to you here from Studio's Room, beside the film, and reads every reply you write here, so talk about the film in plain words.`,
      `It is a chat of its own for this film: it isn't a workstream and never counts toward your workstream limit. Studio sends you its notes and changes here. Use conduit_studio as before, joining with production "${p.title}" first. Notes pinned to a frame, a clip, a sound or an asset have threads of their own: answer one with conduit_studio action reply and its id.`,
      home
        ? earlier
          ? `Before this you worked on the film from another chat. What was said there about it, newest last:\n${earlier}`
          : 'Before this you worked on the film from another chat; nothing about it was found there. Search your past chats if you need more.'
        : ''
    ]
      .filter(Boolean)
      .join('\n\n')
    // a gateway that owns its sessions (Hermes 1.0) takes only its own create fields: no terminal width and no
    // seeded messages, so the handoff goes in as the chat's first turn, hidden
    const owned = link.current?.().sessionAuthority === true
    const seed = [
      { role: 'user', content: handoff, display_kind: 'hidden' },
      { role: 'assistant', content: `Understood. I'll work on "${p.title}" here.`, display_kind: 'hidden' }
    ]
    const create = (title?: string) =>
      link.rpc<{ session_id?: string; stored_session_id?: string }>('session.create', {
        ...(owned ? { source: 'gui' } : { cols: 96, source: 'desktop', messages: seed }),
        ...profile,
        ...(title ? { title } : {})
      })
    // a title another chat already has (another bot's chat for this film, an older one of the same name): the bot's
    // name goes on it, and only past that is it made untitled (Hermes titles it from its first turn)
    let made: { session_id?: string; stored_session_id?: string } | undefined
    let name: string | undefined
    for (const title of [filmChatTitle(p.title), `${filmChatTitle(p.title)} · ${a.name.slice(0, 40)}`, undefined]) {
      try {
        made = await create(title)
        name = title
        break
      } catch (e) {
        if (!title || !/title/i.test((e as Error).message ?? '')) throw e
      }
    }
    const stored = made?.stored_session_id || made?.session_id
    if (!made || !stored) throw new Error('Hermes made no chat')
    const session = made.session_id || stored
    // the handoff goes in before the pin where it isn't seeded: if it fails, the next note or Try again makes the chat
    // again (a titled create there reopens the same chat) and hands over then, rather than finding a chat with none
    if (owned) await this.hidden(link, session, a.profile, [handoff, first?.trim() || `Join "${p.title}" with conduit_studio now, then answer once, in one short line, that you're ready to work on it here.`].join('\n\n'))
    // an untitled chat pins '' as its name: Studio names no chat to the bot, rather than the title another chat has
    p.pinChat(a.id, stored, home, name ?? '')
    p.log(`${a.name} has a chat for this film now`)
    if (!owned && first?.trim()) await this.hidden(link, session, a.profile, first)
    return stored
  }

  private async hidden(link: HermesLink, session_id: string, profile: string | undefined, text: string): Promise<void> {
    try {
      await link.rpc('prompt.submit', { session_id, text, display_kind: 'hidden', ...this.scoped(profile) })
    } catch (e) {
      // a Hermes that has no hidden turns: it shows as a message in the chat
      if (!/display_kind/.test((e as Error).message ?? '')) throw e
      await link.rpc('prompt.submit', { session_id, text, ...this.scoped(profile) })
    }
  }

  /**
   * Studio's poke in the bot's film chat, hidden: a running turn is steered, otherwise it starts one. The chat is
   * made first when the bot has none yet. `poke` is the relay's, which reaches the chat the agent is pinned to.
   */
  async poke(p: ChatProduction, a: Agent, text: string, poke: (a: Agent, text: string) => Promise<{ ok: boolean; why?: string }>): Promise<{ ok: boolean; why?: string }> {
    const line = text.trim()
    if (!line) return { ok: false, why: 'nothing to say' }
    try {
      const { started } = await this.ensure(p, a, line)
      return started ? { ok: true } : poke(p.agentById(a.id) ?? a, line)
    } catch (e) {
      return { ok: false, why: (e as Error).message || 'Hermes refused it' }
    }
  }
}
