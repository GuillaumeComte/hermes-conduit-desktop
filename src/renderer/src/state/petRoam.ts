/**
 * The floating pet wandering the window while its bot rests, as Hermes Desktop's does (its roam-behavior.ts): mostly
 * it loafs, now and then it strolls across, so it reads as a calm critter rather than a fidgeting one. Off until
 * picked on this computer; never under Reduce Motion, while you drag it, while its bubble is open or while the bot
 * works. Here it strolls along the line it was put on (Hermes Desktop also hops between the app's panels).
 */
import { atom } from 'nanostores'

export type Rng = () => number

const ROAM_KEY = 'conduit.pets.roam'

export const $petsRoam = atom<boolean>((() => {
  try {
    return localStorage.getItem(ROAM_KEY) === 'on'
  } catch {
    return false
  }
})())

export function letPetsRoam(on: boolean) {
  $petsRoam.set(on)
  try {
    if (on) localStorage.setItem(ROAM_KEY, 'on')
    else localStorage.removeItem(ROAM_KEY)
  } catch {
    // Kept for this run only.
  }
}

/** A rest between beats: mostly short, the occasional long loaf (an exponential draw, clamped), as Hermes Desktop's. */
export const REST = { meanMs: 4200, minMs: 1500, maxMs: 13000 }
/** Most beats the pet keeps resting. */
export const REST_CHANCE = 0.62
/** How fast it strolls, in pixels a second at its normal size. */
export const STROLL_PX_PER_S = 70

export function restMs(rng: Rng = Math.random): number {
  const u = 1 - rng()
  return Math.min(REST.maxMs, Math.max(REST.minMs, -Math.log(u) * REST.meanMs))
}

/** Whether this beat it strolls (else it keeps resting). */
export function strolls(rng: Rng = Math.random): boolean {
  return rng() >= REST_CHANCE
}

/**
 * Where a stroll goes (the pet's left edge): toward the side with more room most of the time, and far enough to cross
 * some of the window (a good share of the room, at least 110 px where there's that much), kept inside the window.
 */
export function strollTarget(x: number, width: number, viewWidth: number, rng: Rng = Math.random): number {
  // The 8 px a drag keeps from the window's edges (petPoint), so a stroll rests where a drop could.
  const min = Math.min(STROLL_EDGE, Math.max(0, viewWidth - width) / 2)
  const max = Math.max(min, viewWidth - width - min)
  const left = x - min
  const right = max - x
  if (max <= min) return min
  const towardRoom = rng() < 0.85
  const goRight = towardRoom ? right >= left : right < left
  const room = goRight ? right : left
  if (room < 1) return x
  const least = Math.min(room, Math.max(110, room * 0.45))
  const distance = least + (room - least) * rng()
  return Math.round(Math.min(max, Math.max(min, goRight ? x + distance : x - distance)))
}

/** A stroll's margin from the window's edges, a drag's (pets.ts petPoint). */
export const STROLL_EDGE = 8

/** One frame's step toward the target: never past it. */
export function stepToward(x: number, target: number, seconds: number, speed = STROLL_PX_PER_S): number {
  const step = speed * Math.max(0, seconds)
  return Math.abs(target - x) <= step ? target : x + Math.sign(target - x) * step
}
