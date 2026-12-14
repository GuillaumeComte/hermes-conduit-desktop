/**
 * Each Hermes dashboard's bots and pictures, as Studio last read them, so the window can draw each bot as Conduit's
 * main window does (its color, its starter face or picture, and the glow color worked out across the roster).
 */
import type { HermesLink } from './hermes'

export interface HostLooks {
  /** profiles.list's answer, as Conduit's main window reads it. */
  profiles: unknown
  /** Each pictured bot's picture (profiles.get_asset's answer): its glow color comes from it, as in the main window. */
  avatars: Record<string, unknown>
}

export const LOOKS_FOR_MS = 5 * 60_000
/** How long a read again may take before the faces already drawn are given meanwhile. */
export const LOOKS_WAIT_MS = 3_000

export class LooksCache {
  private read = new Map<string, { at: number; look: Promise<HostLooks>; seq: number }>()
  /** Each dashboard's last good read, given while a read again is slow (a dashboard that never answers). */
  private last = new Map<string, HostLooks>()
  /** Which read gave it, by the order reads started in. */
  private lastAt = new Map<string, number>()
  private seq = 0

  constructor(private now: () => number = Date.now) {}

  /**
   * The dashboard's looks: read again when asked fresh or once the last read is old, else the last read; a closed
   * dashboard keeps the faces it last gave and one never read gives none. A failed read is tried again next time.
   */
  async forHost(host: string, link: Pick<HermesLink, 'isOpen' | 'rpc'> | null | undefined, fresh: boolean): Promise<HostLooks | undefined> {
    let kept = this.read.get(host)
    if (!link?.isOpen()) return kept ? kept.look.catch(() => undefined) : undefined
    if (fresh || !kept || this.now() - kept.at > LOOKS_FOR_MS) {
      const look = (async (): Promise<HostLooks> => {
        const profiles = await link.rpc<{ profiles?: { name?: unknown; has_avatar?: unknown }[] }>('profiles.list', {})
        const pictured = (Array.isArray(profiles?.profiles) ? profiles.profiles : []).filter(x => x && x.has_avatar === true && typeof x.name === 'string').map(x => x.name as string)
        const avatars: Record<string, unknown> = {}
        // every pictured bot, as the main window reads them, so a glow color matches it
        await Promise.all(pictured.map(async name => {
          avatars[name] = await link.rpc('profiles.get_asset', { name, asset: 'avatar' }).catch(() => null)
        }))
        return { profiles, avatars }
      })()
      const entry = { at: this.now(), look, seq: ++this.seq }
      kept = entry
      this.read.set(host, entry)
      // only this read's own entry goes: a newer one started meanwhile stays
      // a read that a newer one replaced never puts its older faces back, unless every newer one failed
      look.then(
        l => {
          const now = this.read.get(host)
          // never over faces a read started after it gave
          if (now !== entry && (now || (this.lastAt.get(host) ?? -Infinity) > entry.seq)) return
          this.last.set(host, l)
          this.lastAt.set(host, entry.seq)
        },
        () => this.read.get(host) === entry && this.read.delete(host)
      )
    }
    // that dashboard couldn't say: its bots keep their letters for now (or the faces it gave before)
    const reading = kept.look.catch(() => this.last.get(host))
    const before = this.last.get(host)
    if (!before) return reading
    let timer: ReturnType<typeof setTimeout> | undefined
    const meanwhile = new Promise<HostLooks>(done => (timer = setTimeout(() => done(before), LOOKS_WAIT_MS)))
    return Promise.race([reading, meanwhile]).finally(() => clearTimeout(timer))
  }
}
