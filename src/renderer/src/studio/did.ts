/** What an agent last did, in words, and how long ago: drawn wherever an idle agent shows (the Room, the faces, the panel beside a chat). */
import { useEffect, useState } from 'react'
import { t } from '@shared/i18n'
import type { AgentDid } from '@shared/studio'

export const ago = (ms: number) => {
  const s = Math.round((Date.now() - ms) / 1000)
  return s < 60 ? t('{n} s ago', { n: s }) : s < 3600 ? t('{n} min ago', { n: Math.round(s / 60) }) : t('{n} h ago', { n: Math.round(s / 3600) })
}

/** Each kind in words; a Record, so a kind added to AgentDid without words here fails to compile. */
const WORDS: Record<AgentDid['kind'], (what: string) => string> = {
  ack: () => t('Closed a note'),
  reply: () => t('Answered on a note'),
  film: () => t('Wrote to you about the film'),
  suggest: what => (what ? t('Suggested: {what}', { what }) : t('Made a suggestion')),
  publish: what => t('Put {what} on the shelf', { what }),
  need: what => t('Asked you for {what}', { what }),
  plan: () => t('Changed the plan'),
  board: () => t('Laid out the shot list'),
  page: what => (what ? t('Wrote the {what} page', { what }) : t('Wrote a Plan page')),
  transcript: what => (what ? t('Wrote the transcript of {what}', { what }) : t('Wrote a transcript'))
}

/** The last thing an agent did, as Studio saw it, and how long ago: shown while it is idle, so it never goes stale. */
export const didLine = (d: AgentDid): string => {
  // a kind a newer Studio saved, read by this one, says only when
  const words = Object.hasOwn(WORDS, d.kind) ? WORDS[d.kind](d.what ?? '') : undefined
  return words ? `${words} · ${ago(d.at)}` : ago(d.at)
}

/** Draws its component again every `ms`, so a "how long ago" keeps counting while nothing else changes. */
export function useTick(ms = 15_000): void {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set(n => n + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

/** An idle agent's last action, its age counting up. */
export function DidLine({ did }: { did: AgentDid }) {
  useTick()
  return didLine(did)
}
