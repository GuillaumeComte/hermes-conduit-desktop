/**
 * Prompts, wherever they show (the Shelf, a shot in the Plan, For you to generate): what an agent asked the person to
 * make elsewhere, to copy, rewrite before making, drop the result on or say isn't needed; and the prompt a version on
 * the shelf was made from, to copy.
 */
import { useEffect, useRef, useState } from 'react'
import type { Need, StudioView } from '@shared/studio'
import { formatDate, t } from '@shared/i18n'
import { host } from './api'
import { Ic } from './icons'
import { addOwnFiles, dropTarget } from './own'

/** Copies text, saying so for a moment. */
function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => (setCopied(true), clearTimeout(timer.current), (timer.current = setTimeout(() => setCopied(false), 1500))),
      () => {}
    )
  return [copied, copy]
}

/** Who wrote a prompt: the person, or the agent by its id. */
const writer = (v: StudioView, by: string) => (by === 'you' ? t('You') : (v.agents.find(a => a.id === by)?.name ?? t('An agent')))
const when = (at: number) => formatDate(at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The prompt a version was made from, with what it was for and a Copy button. */
export function PromptBox({ prompt, tool, label }: { prompt: string; tool?: string; label?: string }) {
  const [copied, copy] = useCopy()
  const [all, setAll] = useState(false)
  const long = prompt.length > 280
  return (
    <div className="prompt-box">
      <div className="pb-top">
        <span className="pb-cap">{label ?? t('Made from this prompt')}</span>
        {tool ? <span className="chip">{tool}</span> : null}
        <span className="grow" />
        <button className="ghost small" onClick={() => copy(prompt)}>
          {copied ? t('Copied') : t('Copy prompt')}
        </button>
      </div>
      <p className={'need-prompt' + (long && !all ? ' clamp' : '')}>{prompt}</p>
      {long ? (
        <button className="link small" onClick={() => setAll(!all)}>
          {all ? t('Show less') : t('Show all')}
        </button>
      ) : null}
    </div>
  )
}

/** An open ask: the prompt to copy or rewrite, and a place to drop what the person made from it. */
export function NeedCard({ v, n, shot }: { v: StudioView; n: Need; shot?: string }) {
  const [over, setOver] = useState(false)
  const [copied, copy] = useCopy()
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [earlier, setEarlier] = useState(false)
  const by = v.agents.find(a => a.id === n.by)?.name ?? t('An agent')
  const give = (files: File[]) => void addOwnFiles(v.id, files, n.id).then(r => setError(r.error ?? ''), (e: Error) => setError(e.message))
  const kindWord = n.kind === 'video' ? t('A clip') : n.kind === 'audio' ? t('A sound') : t('A still')
  const save = async () => {
    if (editing === null || busy) return
    setBusy(true)
    const r = await host().act(v.id, { op: 'need-edit', id: n.id, prompt: editing })
    setBusy(false)
    if (r.error) return setError(r.error)
    setEditing(null)
    setError('')
  }
  return (
    <div role="listitem" className={'need card' + (over ? ' over' : '')} {...dropTarget(give, setOver)}>
      <div className="need-top">
        <Ic n={n.kind === 'audio' ? 'wave' : n.kind === 'video' ? 'film' : 'shelf'} s={16} />
        <b className="grow">{n.slot}</b>
        {n.tool ? <span className="chip">{n.tool}</span> : null}
        <span className="chip st-new">{t('Needed')}</span>
      </div>
      <div className="dim small">
        {[kindWord, n.shape, n.seconds ? t('{s} s', { s: n.seconds }) : '', shot, n.promptBy === 'you' ? t('asked by {name}, prompt changed by you', { name: by }) : t('for {name}', { name: by })].filter(Boolean).join(' · ')}
      </div>
      {editing === null ? (
        <p className="need-prompt">{n.prompt}</p>
      ) : (
        <textarea
          className="need-edit"
          autoFocus
          value={editing}
          disabled={busy}
          aria-label={t('The prompt')}
          rows={Math.min(12, Math.max(4, Math.ceil(editing.length / 70)))}
          onChange={e => setEditing(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') (e.preventDefault(), setEditing(null), setError(''))
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.preventDefault(), void save())
          }}
        />
      )}
      {n.note ? <div className="dim small">{n.note}</div> : null}
      {error ? <div className="stale small">{error}</div> : null}
      <div className="row">
        {editing === null ? (
          <>
            <button className="ghost" onClick={() => copy(n.prompt)}>
              {copied ? t('Copied') : t('Copy prompt')}
            </button>
            {/* a film on the Hermes host takes what the phone does: its prompt is used as the agent wrote it */}
            {v.home ? null : (
              <>
                <button className="ghost" title={t('Change the prompt before you make it; the agent hears which one you used')} onClick={() => (setError(''), setEditing(n.prompt))}>
                  {t('Edit')}
                </button>
                <button className="ghost" onClick={() => void host().act(v.id, { op: 'drop-need', id: n.id })}>
                  {t('Not needed')}
                </button>
              </>
            )}
            <span className="grow" />
            <button className="on" onClick={() => void host().act(v.id, { op: 'add-own', need: n.id }).then(r => setError(r.error ?? ''))}>
              {t('Add the file…')}
            </button>
          </>
        ) : (
          <>
            <span className="grow" />
            <button className="ghost" disabled={busy} onClick={() => (setEditing(null), setError(''))}>
              {t('Cancel')}
            </button>
            <button className="on" disabled={busy || !editing.trim()} onClick={() => void save()}>
              {t('Save the prompt')}
            </button>
          </>
        )}
      </div>
      {n.earlier?.length ? (
        <div className="need-earlier">
          <button className="link small" aria-expanded={earlier} onClick={() => setEarlier(!earlier)}>
            {t('Earlier prompts ({n})', { n: n.earlier.length })}
          </button>
          {earlier
            ? n.earlier.map((x, k) => (
                <div key={k} className="need-old">
                  <span className="dim small">{`${writer(v, x.by)} · ${when(x.at)}`}</span>
                  <p className="need-prompt">{x.prompt}</p>
                </div>
              ))
            : null}
        </div>
      ) : null}
      <div className="dim small need-drop">{t('Or drop it here.')}</div>
    </div>
  )
}
