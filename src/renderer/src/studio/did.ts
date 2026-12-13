/** What an agent last did, in words, and how long ago: drawn wherever an idle agent shows (the Room, the Board, the faces, the panel beside a chat). */
import { t } from '@shared/i18n'
import type { AgentDid } from '@shared/studio'

export const ago = (ms: number) => {
  const s = Math.round((Date.now() - ms) / 1000)
  return s < 60 ? t('{n} s ago', { n: s }) : s < 3600 ? t('{n} min ago', { n: Math.round(s / 60) }) : t('{n} h ago', { n: Math.round(s / 3600) })
}

/** The last thing an agent did, as Studio saw it, and how long ago: shown while it is idle, so it never goes stale. */
export const didLine = (d: AgentDid): string => {
  const what = d.what ?? ''
  const words =
    d.kind === 'ack' ? t('Closed a note')
    : d.kind === 'reply' ? t('Answered on a note')
    : d.kind === 'film' ? t('Wrote to you about the film')
    : d.kind === 'suggest' ? (what ? t('Suggested: {what}', { what }) : t('Made a suggestion'))
    : d.kind === 'publish' ? t('Put {what} on the shelf', { what })
    : d.kind === 'need' ? t('Asked you for {what}', { what })
    : d.kind === 'plan' ? t('Changed the plan')
    : d.kind === 'board' ? t('Laid out the shot list')
    : d.kind === 'page' ? (what ? t('Wrote the {what} page', { what }) : t('Wrote a Plan page'))
    : what ? t('Wrote the transcript of {what}', { what })
    : t('Wrote a transcript')
  return `${words} · ${ago(d.at)}`
}
