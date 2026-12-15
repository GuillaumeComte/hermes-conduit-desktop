import { createContext, useContext } from 'react'
import { $petsOut, $petsShown, isOut, usePet, useStore } from '../state/pets'
import { callPetState, type CallBarPhase } from '../state/callLevel'
import { PetSprite } from './PetSprite'

/** The bot a call is with, for its pet beside the call's bars: ChatCall's profile. Outside a call, none. */
export const CallPetProfile = createContext<string | null>(null)

/** The call's bot's pet, small beside its bars, when this computer shows pets and the bot has one. */
export function CallPet({ phase, muted = false }: { phase: CallBarPhase; muted?: boolean }) {
  const profile = useContext(CallPetProfile)
  const shown = useStore($petsShown)
  // A popped-out pet stays the one pet: its own window is over everything.
  const out = isOut(useStore($petsOut), profile ?? '')
  const pet = usePet(profile ?? undefined, undefined, shown && profile !== null && !out)
  if (!shown || profile === null || out || !pet) return null
  return <PetSprite info={pet} state={callPetState(phase, muted)} height={34} className="call-pet" />
}
