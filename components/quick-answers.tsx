'use client'
import { useState } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import type { QuickAnswer } from '@/lib/quick-answer'

const ICON: Record<Exclude<QuickAnswer['kind'], 'color'>, string> = { math: '=', date: '🌙', time: '🕑' }

export function useAnswerCopy() {
  const { copied, copy } = useCopyToClipboard()
  const [last, setLast] = useState('')
  return {
    copiedText: copied ? last : null,
    copyAnswer: (a: QuickAnswer) => { setLast(a.copy); void copy(a.copy) },
  }
}

/** Inside of an answer row: what was asked, the answer, and what pressing it does. */
export function AnswerBody({ answer, copied }: { answer: QuickAnswer; copied: boolean }) {
  return (
    <>
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background font-mono text-base text-accent-soft" style={answer.kind === 'color' ? { background: answer.copy } : undefined}>
        {answer.kind === 'color' ? '' : ICON[answer.kind]}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block break-words text-lg font-semibold leading-snug text-fg ${answer.kind === 'date' ? 'font-display' : 'font-mono'}`}>{answer.text}</span>
        <span className="block break-words text-xs text-fg/70">{answer.note}</span>
      </span>
      <span aria-live="polite" className="shrink-0 text-xs text-fg/70">{copied ? 'Đã copy' : 'Copy'}</span>
    </>
  )
}
