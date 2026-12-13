/**
 * Agents' faces in Studio as Conduit draws them everywhere else: a Hermes bot's picture (else its starter face, on
 * the color Hermes keeps for it) and its glow color, worked out the way the main window does (the pick on this
 * computer, else its picture's main color across the roster, else its Hermes color, else its starter face's). An
 * agent with no Hermes profile (Claude Code, Codex) keeps its letter on a color of its name.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { AgentView, StudioView } from '@shared/studio'
import { avatarUrl, keptColor, rosterFromProfiles } from '../state/bots'
import { assignGlows, glowFor, paletteOf, readPicks, rgbFromHex, subscribePicks, type RGB } from '../state/glowColors'
import { starterFace } from '../state/starterFaces'
import { useFace } from '../state/useFace'
import { StarterFaceArt } from '../components/StarterFaceArt'
import { host } from './api'

export interface Look {
  color: string
  avatar: string | null
  /** Its starter face, and the color Hermes keeps for the bot (the face's background), for a bot with no picture. */
  face: number
  kept?: string
}

interface Read {
  agents: Record<string, { host: string; profile: string }>
  hosts: Record<string, { profiles: unknown; avatars: Record<string, unknown> }>
}

/** A palette whose letter faces never take gold (yours), blue (an agent at work) or green (sound). */
const LETTER = ['#e39a78', '#b9a2f0', '#78c6d9', '#f0a3c0', '#c8b6a6']

/** The color of an agent's letter face, from its name, for an agent with no Hermes profile. */
export function letterColor(name: string): string {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return LETTER[h % LETTER.length]
}

/** The picks made on this computer for a dashboard, whichever way its address is written. */
const picksFor = (dashboard: string) => ({ ...readPicks(dashboard.replace(/\/+$/, '')), ...readPicks(dashboard.replace(/\/*$/, '/')), ...readPicks(dashboard) })

/** Each Hermes bot's look, by agent id, from what main read of its dashboard. */
export async function looksFrom(read: Read): Promise<Record<string, Look>> {
  const out: Record<string, Look> = {}
  for (const [dashboard, h] of Object.entries(read.hosts)) {
    const roster = rosterFromProfiles(h.profiles)
    const all = [...roster.bots, ...roster.hidden]
    const pictures: Record<string, string> = {}
    for (const [name, raw] of Object.entries(h.avatars)) {
      const url = avatarUrl(raw)
      if (url) pictures[name] = url
    }
    const palettes: Record<string, RGB[]> = Object.fromEntries(await Promise.all(Object.entries(pictures).map(async ([name, url]) => [name, await paletteOf(url)] as const)))
    const picked = Object.fromEntries(Object.entries(picksFor(dashboard)).flatMap(([name, hex]) => (rgbFromHex(hex) ? [[name, rgbFromHex(hex)!]] : [])))
    const assigned = assignGlows(
      all.map(b => b.name),
      palettes,
      picked
    )
    for (const [id, at] of Object.entries(read.agents)) {
      if (at.host !== dashboard) continue
      const bot = all.find(b => b.name === at.profile) ?? (at.profile === 'default' ? all.find(b => b.isDefault) : undefined)
      if (!bot) continue
      out[id] = { color: glowFor(bot.name, assigned, all), avatar: pictures[bot.name] ?? null, face: bot.face, kept: keptColor(bot.color) }
    }
  }
  return out
}

/** Every Hermes agent's look in this production, read again when its agents change, the window comes back, or a pick changes. */
export function useLooks(v: StudioView | null): Record<string, Look> {
  const [looks, setLooks] = useState<Record<string, Look>>({})
  const [tick, setTick] = useState(0)
  // only a read asked for by a change (back in the window, a pick) skips main's cache; the next plain one doesn't
  const fresh = useRef(false)
  const key = v ? `${v.id}|${v.agents.filter(a => a.kind === 'hermes').map(a => `${a.id}@${a.host ?? ''}/${a.profile ?? ''}`).join(',')}` : ''
  useEffect(() => {
    let last = Date.now()
    // back in the window after a while: a picture or color may have changed in Conduit's main window
    const back = () => {
      if (Date.now() - last < 60_000) return
      last = Date.now()
      fresh.current = true
      setTick(n => n + 1)
    }
    const picks = () => ((fresh.current = true), setTick(n => n + 1))
    // another window's storage writes are many (chat marks, drafts): only a color pick there counts
    const stored = (e: StorageEvent) => e.key?.startsWith('conduit.glowPicks.') && picks()
    window.addEventListener('focus', back)
    window.addEventListener('storage', stored)
    const off = subscribePicks(picks)
    return () => {
      window.removeEventListener('focus', back)
      window.removeEventListener('storage', stored)
      off()
    }
  }, [])
  useEffect(() => {
    if (!v || !key.includes('@')) return void setLooks({})
    let live = true
    const again = fresh.current
    fresh.current = false
    void host()
      .act(v.id, { op: 'agent-looks', fresh: again })
      .then(r => (r.ok ? looksFrom(r.ok as Read) : null))
      .then(next => {
        if (live && next) setLooks(next)
      })
      .catch(() => {})
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick])
  return looks
}

export const LooksContext = createContext<Record<string, Look>>({})

/** The look of an agent named by its id or its name (shelf versions keep the name), if it has one. */
export function useLookOf(agents: AgentView[]): (who: string | null | undefined) => Look | undefined {
  const looks = useContext(LooksContext)
  return useMemo(() => {
    return (who: string | null | undefined) => {
      if (!who) return undefined
      const a = agents.find(x => x.id === who) ?? agents.find(x => x.name === who)
      return a ? looks[a.id] : undefined
    }
  }, [agents, looks])
}

/** An agent's face: its picture or starter face when it is a Hermes bot, else its letter. */
export function AgentFace({ name, look, className, title, style }: { name: string; look?: Look; className?: string; title?: string; style?: CSSProperties }) {
  // a moving picture shows its first frame, as the main window's rows keep it
  const avatar = useFace(look?.avatar ?? null, false)
  return (
    <span className={`face${className ? ` ${className}` : ''}${look ? ' pictured' : ''}`} style={{ ['--face' as string]: look?.color ?? letterColor(name), ...style }} title={title}>
      {look ? look.avatar ? avatar ? <img src={avatar} alt="" draggable={false} /> : null : <StarterFaceArt face={starterFace(look.face)} background={look.kept} /> : Array.from(name)[0]?.toUpperCase()}
    </span>
  )
}
