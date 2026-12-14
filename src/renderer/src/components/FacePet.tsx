import { $petsShown, petStateFor, usePet, useStore, type PetActivity } from '../state/pets'
import { PetSprite } from './PetSprite'

/**
 * A bot's pet, small, in the corner of its face: moving only while the bot
 * works or waits on you, its first idle frame otherwise, so a glance down the
 * list shows who's busy. Nothing while the bot has no pet or pets are off.
 * The words beside the face say the same, so it's hidden from screen readers.
 */
export function FacePet({ profile, host, height, activity }: { profile: string; host?: string; height: number; activity: PetActivity }) {
  const shown = useStore($petsShown)
  const info = usePet(profile, host, shown)
  if (!info) return null
  const state = petStateFor(activity)
  return <PetSprite className="face-pet" info={info} state={state} height={height} still={state === 'idle'} />
}
