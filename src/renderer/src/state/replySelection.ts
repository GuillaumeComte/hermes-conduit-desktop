import { passageOccurrence } from './passageRange'

/**
 * A reply's selection: its text and the row it's in, when it lies within one finished reply, and `at`, which showing
 * of the text it is when the reply holds it more than once (issue 4524).
 */
export function replySelection(): { key: string; text: string; at?: number } | null {
  const selection = window.getSelection()
  const text = selection?.toString() ?? ''
  if (!selection || selection.rangeCount === 0 || !text.trim()) return null
  const range = selection.getRangeAt(0)
  const replyOf = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('.assistant[data-key]')
  const start = replyOf(range.startContainer)
  if (!start || start !== replyOf(range.endContainer) || !start.dataset.key) return null
  // Nor is its head (the bot's name): a selection dragged from it starts after it, one within it is none
  // (desktop#1897's review), as passageRange leaves both out of a reply's showings.
  const head = start.querySelector(':scope > .reply-head')
  let picked = range
  let words = text
  if (head && head.contains(range.startContainer)) {
    if (head.contains(range.endContainer)) return null
    picked = range.cloneRange()
    picked.setStartAfter(head)
    words = picked.toString()
    if (!words.trim()) return null
  }
  // The reply's foot (its time and buttons) isn't the reply's words: a selection dragged into it stops before it.
  const foot = start.querySelector(':scope > .reply-foot')
  if (foot && picked.intersectsNode(foot)) {
    const into = picked.cloneRange()
    if (picked.comparePoint(foot, 0) >= 0) into.setStartBefore(foot)
    const tail = into.toString().trim()
    const trimmed = words.trimEnd()
    const kept = tail && trimmed.endsWith(tail) ? trimmed.slice(0, -tail.length).trimEnd() : trimmed
    if (!kept.trim()) return null
    return withAt(start, start.dataset.key, kept, picked)
  }
  return withAt(start, start.dataset.key, words, picked)
}

function withAt(row: HTMLElement, key: string, text: string, range: Range): { key: string; text: string; at?: number } {
  const at = passageOccurrence(row, text, range)
  return at ? { key, text, at } : { key, text }
}
