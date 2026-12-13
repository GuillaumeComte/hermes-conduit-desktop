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

export class LooksCache {
  private read = new Map<string, { at: number; look: Promise<HostLooks> }>()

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
      const entry = { at: this.now(), look }
      kept = entry
      this.read.set(host, entry)
      // only this read's own entry goes: a newer one started meanwhile stays
      look.catch(() => this.read.get(host) === entry && this.read.delete(host))
    }
    // that dashboard couldn't say: its bots keep their letters for now
    return kept.look.catch(() => undefined)
  }
}
