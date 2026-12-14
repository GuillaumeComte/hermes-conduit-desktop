/**
 * Hermes Desktop's `ctx.pet` (desktop-plugin-sdk.md, "Pet bubble"): a plugin's
 * short line in the pet's bubble, under the plugin's name. The host's rules,
 * as Hermes Desktop keeps them: plain text on one line, at most 120
 * characters; gone after its time (6 s unless asked, 1 to 30 s); three lines
 * a plugin at most, the oldest going; ten lines a plugin every 10 seconds;
 * and all of a plugin's lines gone with it.
 */
import { $petVisible, clearPetLines, sayOnPet, $petLines, type PetLine } from '../state/pets'

export const PET_LINE_MAX = 120
const DEFAULT_TTL = 6000
const MIN_TTL = 1000
const MAX_TTL = 30000
const PER_PLUGIN = 3
const RATE = 10
const RATE_WINDOW = 10_000

/** Control characters and direction overrides out, whitespace to single spaces, cut at the cap. */
export function petText(text: unknown): string {
  // eslint-disable-next-line no-control-regex
  const plain = String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g, ' ')
  const line = plain.replace(/\s+/g, ' ').trim()
  return line.length > PET_LINE_MAX ? `${line.slice(0, PET_LINE_MAX - 1)}…` : line
}

type Tone = PetLine['tone']
const TONES = new Set<Tone>(['info', 'wait', 'error', 'success'])

export function pluginPet(pluginId: string, pluginName: string, tracked: (dispose: () => void) => () => void) {
  const said: number[] = []
  let counter = 0
  // Every line the plugin still has up goes when it's turned off or loaded again.
  tracked(() => clearPetLines(pluginId))
  return {
    visible: $petVisible,
    say(text: unknown, options: { id?: unknown; tone?: unknown; ttlMs?: unknown } = {}): () => void {
      const now = Date.now()
      while (said.length && now - said[0]! > RATE_WINDOW) said.shift()
      if (said.length >= RATE) {
        console.warn(`[plugin:${pluginId}] pet.say: more than ${RATE} lines in 10 seconds; this one was dropped`)
        return () => {}
      }
      const words = petText(text)
      if (!words) return () => {}
      said.push(now)
      const ttl = typeof options.ttlMs === 'number' && Number.isFinite(options.ttlMs) ? Math.min(MAX_TTL, Math.max(MIN_TTL, options.ttlMs)) : DEFAULT_TTL
      const tone = TONES.has(options.tone as Tone) ? (options.tone as Tone) : undefined
      const id = typeof options.id === 'string' && options.id ? options.id : `line-${++counter}`
      const mine = $petLines.get().filter(line => line.pluginId === pluginId && line.id !== id)
      // A fourth line puts out the oldest.
      for (const old of mine.slice(0, Math.max(0, mine.length - (PER_PLUGIN - 1)))) clearPetLines(pluginId, old.id)
      return sayOnPet({ pluginId, pluginName, id, text: words, tone, until: now + ttl })
    },
    clear(id?: unknown) {
      clearPetLines(pluginId, typeof id === 'string' ? id : undefined)
    }
  }
}
