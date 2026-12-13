/**
 * The sound Conduit's notifications play on this computer (an App Store review of the
 * phone, 2026-12-12: "so we can acoustically distinguish Conduit's notifications from
 * others"; hermes-conduit's NotificationSound): the system's own, as before and until one
 * is picked, or one of the tones the phone ships, by the same names, so a notification
 * sounds alike on both. The files are hermes-conduit's, written by its
 * scripts/make-ringtones.py. Kept on this computer.
 *
 * A system notification can't play a file of Conduit's on Windows or Linux, so with a tone
 * picked the notification goes out silent and Conduit plays the tone itself. The system's
 * Do Not Disturb or Focus doesn't silence that, as Settings says; System sound leaves it
 * to the system.
 */
import { t } from '../../../shared/i18n'
import chime from '../assets/notification-sounds/notification-chime.wav'
import lantern from '../assets/notification-sounds/notification-lantern.wav'
import ripple from '../assets/notification-sounds/notification-ripple.wav'
import signal from '../assets/notification-sounds/notification-signal.wav'
import beacon from '../assets/notification-sounds/notification-beacon.wav'
import orbit from '../assets/notification-sounds/notification-orbit.wav'

export type NotificationSound = 'system' | 'chime' | 'lantern' | 'ripple' | 'signal' | 'beacon' | 'orbit'

export const NOTIFICATION_SOUNDS: NotificationSound[] = ['system', 'chime', 'lantern', 'ripple', 'signal', 'beacon', 'orbit']

const FILES: Record<Exclude<NotificationSound, 'system'>, string> = { chime, lantern, ripple, signal, beacon, orbit }

/** Where the pick is kept, for a Settings row in another window to follow. */
export const NOTIFICATION_SOUND_KEY = 'conduit.notificationSound'
const KEY = NOTIFICATION_SOUND_KEY

export function loadNotificationSound(storage?: Pick<Storage, 'getItem'>): NotificationSound {
  try {
    const saved = (storage ?? localStorage).getItem(KEY)
    return NOTIFICATION_SOUNDS.includes(saved as NotificationSound) ? (saved as NotificationSound) : 'system'
  } catch {
    return 'system'
  }
}

export function saveNotificationSound(sound: NotificationSound, storage?: Pick<Storage, 'setItem' | 'removeItem'>): void {
  try {
    const kept = storage ?? localStorage
    if (sound === 'system') kept.removeItem(KEY)
    else kept.setItem(KEY, sound)
  } catch {
    // The system's own again next launch.
  }
}

export function notificationSoundTitle(sound: NotificationSound): string {
  switch (sound) {
    case 'system': return t('System sound')
    case 'chime': return t('Chime')
    case 'lantern': return t('Lantern')
    case 'ripple': return t('Ripple')
    case 'signal': return t('Signal')
    case 'beacon': return t('Beacon')
    case 'orbit': return t('Orbit')
  }
}

/** The tone's file, or null for the system's own. */
export function notificationSoundFile(sound: NotificationSound): string | null {
  return sound === 'system' ? null : FILES[sound]
}

let playing: HTMLAudioElement | null = null

/** Plays a tone once, stopping one this window still plays (a burst of its notifications sounds once at a time). */
export function playNotificationSound(sound: NotificationSound): void {
  const file = notificationSoundFile(sound)
  playing?.pause()
  playing = null
  if (!file) return
  const audio = new Audio(file)
  playing = audio
  audio.addEventListener('ended', () => {
    if (playing === audio) playing = null
  })
  void audio.play().catch(() => {
    if (playing === audio) playing = null
  })
}

/**
 * A notification's options with the picked tone: silent for the system when Conduit plays
 * its own, and whether it should. A notification asked to be silent stays silent.
 */
export function withNotificationSound(options: NotificationOptions, sound: NotificationSound): { options: NotificationOptions; plays: NotificationSound | null } {
  if (options.silent === true || sound === 'system') return { options, plays: null }
  return { options: { ...options, silent: true }, plays: sound }
}
