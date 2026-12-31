'use client'
import { useMemo, useState } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { QUICK_EXAMPLES, quickAnswers, type QuickAnswer } from '@/lib/quick-answer'
import { FOCUS, Sheet } from './tool-ui'

const ICON: Record<Exclude<QuickAnswer['kind'], 'color'>, string> = { math: '=', date: '🌙', time: '🕑', unit: '⇄', code: '0x', text: 'Aa', salary: '💰', secret: '🔑', random: '🎲', cron: '⏱' }
/** Answers that are words, not figures to copy digit by digit. */
const WORDS: QuickAnswer['kind'][] = ['date', 'random', 'salary', 'text', 'cron']

/**
 * The answers for what is typed, and what pressing one does: a draw is drawn again, anything else is copied.
 * Draws stay the same while the query does, so the answer does not change under the finger.
 */
export function useQuickAnswers(query: string) {
  const [round, setRound] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new round means a new draw
  const answers = useMemo(() => quickAnswers(query), [query, round])
  const { copied, copy } = useCopyToClipboard()
  const [last, setLast] = useState('')
  return {
    answers,
    copiedText: copied ? last : null,
    act: (a: QuickAnswer) => {
      if (a.again) setRound((r) => r + 1)
      else { setLast(a.copy); void copy(a.copy) }
    },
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
        <span aria-live={answer.again ? 'polite' : undefined} className={`block break-words text-lg font-semibold leading-snug text-fg ${WORDS.includes(answer.kind) ? 'font-display' : 'font-mono'} ${answer.kind === 'secret' ? 'break-all' : ''}`}>{answer.text}</span>
        <span className="block break-words text-xs text-fg/70">{answer.note}</span>
      </span>
      <span aria-live="polite" className="shrink-0 text-xs text-fg/70">{answer.again ? 'Lại' : copied ? 'Đã copy' : 'Copy'}</span>
    </>
  )
}

/** Everything the search box answers by itself, as examples to press. */
export function QuickExamples({ onPick, onClose }: { onPick: (example: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Gõ là có câu trả lời" onClose={onClose}>
      <p className="mb-4 text-sm text-fg/70">Ô tìm kiếm tự tính, tự đổi ngay khi bạn gõ. Bấm một ví dụ để thử, Enter để copy kết quả.</p>
      <div className="space-y-4">
        {QUICK_EXAMPLES.map((group) => (
          <section key={group.label}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg/60">{group.label}</h3>
            <div className="flex flex-wrap gap-2">
              {group.examples.map((example) => (
                <button key={example} type="button" onClick={() => onPick(example)} className={`min-h-[40px] rounded-lg border border-border bg-background px-3 font-mono text-sm text-fg/80 transition-colors hover:border-accent/50 hover:text-fg ${FOCUS}`}>
                  {example}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Sheet>
  )
}
