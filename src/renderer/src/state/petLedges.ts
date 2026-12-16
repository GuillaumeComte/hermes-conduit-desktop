/**
 * What the wandering pet can stand on right now (petRoam.ts): the window's floor, and the tops of the composer and
 * of the chat's bubbles, step rows and cards that show, measured from the page each time it's asked, so the pet
 * follows the chat scrolling, the composer growing and the window resizing.
 */
import { FEET_DROP_PX, STROLL_EDGE, type Ledge } from './petRoam'
import { TOP_BAND } from './pets'

/** The app's own furniture a pet climbs onto. */
const PERCHES = ['.composer']
/** The chat's: only where the chat shows them (inside its scrolled box, not under its top bar or past its foot). */
const CHAT_PERCHES = ['.bubble', '.step-run', '.card', '.review-card', '.ask', '.quoted-card', '.cron-report']
/** The most surfaces read at once, nearest the floor first. */
const MOST = 40

export interface Rect {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

/**
 * The surfaces a pet `pet` big has under a window `view` big, the floor first: each perch's top edge where the pet
 * fits on it with headroom above (and below the title bar), inside `clip` when it has one (the chat's box), and not
 * flush with the floor or another surface already listed at the same height and span.
 */
export function ledgesFrom(
  perches: readonly { rect: Rect; clip?: Rect }[],
  view: { width: number; height: number },
  pet: { width: number; height: number }
): Ledge[] {
  const floorY = view.height - STROLL_EDGE - FEET_DROP_PX
  const maxX = Math.max(STROLL_EDGE, view.width - pet.width - STROLL_EDGE)
  const ledges: Ledge[] = [{ y: floorY, left: STROLL_EDGE, right: maxX }]
  // What shows, so what blocks: a pet doesn't stand behind the composer or a bubble, it stands on top.
  const solid: Rect[] = []
  for (const { rect, clip } of perches) {
    if (rect.width < 1 || rect.height < 1) continue
    if (clip && (rect.bottom < clip.top + 4 || rect.top > clip.bottom - 4)) continue
    solid.push(rect)
    const y = Math.round(rect.top)
    // Under the title bar's band, with no room above for the pet, or about on the floor.
    if (y - pet.height + FEET_DROP_PX < TOP_BAND || y > floorY - 12) continue
    // Scrolled out of the chat's box (or under its foot).
    if (clip && (y < clip.top + 4 || y > clip.bottom - 4)) continue
    const left = Math.max(STROLL_EDGE, Math.round(rect.left), clip ? Math.round(clip.left) : -Infinity)
    const right = Math.min(maxX, Math.round(rect.right - pet.width), clip ? Math.round(clip.right - pet.width) : Infinity)
    // Narrower than the pet.
    if (right <= left + 2) continue
    if (ledges.some(l => Math.abs(l.y - y) <= 2 && Math.abs(l.left - left) <= 2 && Math.abs(l.right - right) <= 2)) continue
    ledges.push({ y, left, right })
  }
  const carved = ledges.map(l => carve(l, solid, pet))
  // A floor wholly covered stays whole: something to fall to.
  const floor = carved[0]!.length ? carved[0]! : [ledges[0]!]
  const rest = carved.slice(1).flat()
  rest.sort((a, b) => b.y - a.y)
  // The floor's pieces first (resolveLedge falls back to the first), the rest nearest the floor first.
  return [...floor, ...rest].slice(0, MOST + floor.length)
}

/**
 * A surface less the stretches where something solid stands in the pet's way: a box that starts above the surface
 * and reaches into the pet's body standing there (the composer over the floor, a bubble over a card under it).
 */
export function carve(ledge: Ledge, solid: readonly Rect[], pet: { width: number; height: number }): Ledge[] {
  const head = ledge.y - pet.height + FEET_DROP_PX + 8
  let pieces: Ledge[] = [ledge]
  for (const r of solid) {
    if (r.top >= ledge.y - 2 || r.bottom <= head) continue
    const from = r.left - pet.width
    const to = r.right
    const next: Ledge[] = []
    for (const p of pieces) {
      if (to <= p.left || from >= p.right) {
        next.push(p)
        continue
      }
      if (from - 1 > p.left + 2) next.push({ ...p, right: Math.round(from - 1) })
      if (to + 1 < p.right - 2) next.push({ ...p, left: Math.round(to + 1) })
    }
    pieces = next
  }
  return pieces
}

const box = (el: Element): Rect => {
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
}

/** The surfaces on this page now, for a pet `pet` big. */
export function snapshotLedges(pet: { width: number; height: number }): Ledge[] {
  const perches: { rect: Rect; clip?: Rect }[] = []
  for (const selector of PERCHES) for (const el of document.querySelectorAll(selector)) perches.push({ rect: box(el) })
  for (const transcript of document.querySelectorAll('.transcript')) {
    const clip = box(transcript)
    if (clip.width < 1 || clip.height < 1) continue
    for (const el of transcript.querySelectorAll(CHAT_PERCHES.join(','))) perches.push({ rect: box(el), clip })
  }
  return ledgesFrom(perches, { width: window.innerWidth, height: window.innerHeight }, pet)
}
