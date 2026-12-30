'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { ToolCategory } from '@/lib/tools-registry'
import { getSlugVisitOrder } from '@/lib/tool-history'
import { getPinned } from '@/lib/pinned-tools'
import type { QuickAnswer } from '@/lib/quick-answer'
import { NESTED_ITEMS, TOOL_ITEMS, rankBy, searchItems, toolsFor, type SearchItem } from '@/lib/tool-search'
import { AnswerBody, useQuickAnswers } from './quick-answers'

const CAT_COLORS: Record<ToolCategory, string> = {
  utility:      'text-blue-400 [[data-theme=light]_&]:text-blue-700',
  dev:          'text-violet-400 [[data-theme=light]_&]:text-violet-700',
  crypto:       'text-amber-400 [[data-theme=light]_&]:text-amber-700',
  media:        'text-pink-400 [[data-theme=light]_&]:text-pink-700',
  productivity: 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700',
  game:         'text-orange-400 [[data-theme=light]_&]:text-orange-700',
  social:       'text-rose-400 [[data-theme=light]_&]:text-rose-700',
}

const OPEN_EVENT = 'wv-open-palette'
const LIST_ID = 'wv-palette-list'
const optionId = (i: number) => `wv-palette-option-${i}`

/** Header button that opens the palette — the only way in on a phone, where there is no "/" key. */
export function PaletteButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      aria-label="Tìm tool"
      title="Tìm tool ( / )"
      className="flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-fg/60 transition-colors hover:border-accent/50 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
    >
      <Search size={14} />
      <kbd className="hidden rounded border border-border bg-background px-1.5 font-mono text-[11px] sm:inline">/</kbd>
    </button>
  )
}

const TRY = ['tết', '5 inch sang cm', 'lương 30tr', '1.250.000 bằng chữ', 'tung xu', 'uuid']

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  // Pinned then recent, read fresh each time the palette opens.
  const [order, setOrder] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const router = useRouter()

  const { answers, copiedText, act } = useQuickAnswers(query)
  const filtered = useMemo(() => {
    const pool = query.trim() ? [...TOOL_ITEMS, ...NESTED_ITEMS] : TOOL_ITEMS
    const found = searchItems(rankBy(pool, order), query)
    return found.length > 0 ? found : toolsFor(answers)
  }, [query, order, answers])
  /** Answers come first, then tools; the arrow keys walk through both. */
  const count = answers.length + filtered.length

  const show = useCallback(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOrder([...getPinned(), ...getSlugVisitOrder()])
    setQuery('')
    setSelectedIdx(0)
    setOpen(true)
  }, [])

  const close = useCallback((restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus) returnFocusRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (open) {
        if (e.key === 'Escape') { e.preventDefault(); close() }
        return
      }
      const el = e.target as HTMLElement
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable
      const slash = e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey
      const cmdK = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k'
      if (slash || cmdK) {
        e.preventDefault()
        show()
      }
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener(OPEN_EVENT, show)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener(OPEN_EVENT, show)
    }
  }, [open, show, close])

  // Synchronous focus right after opening keeps iOS willing to raise the keyboard.
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])

  // The page behind must not scroll while the palette is up.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(optionId(selectedIdx))?.scrollIntoView?.({ block: 'nearest' })
  }, [open, selectedIdx])

  const navigate = (item: SearchItem) => {
    close(false)
    router.push(item.href)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    const last = count - 1
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx((i) => (i >= last ? 0 : i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx((i) => (i <= 0 ? Math.max(0, last) : i - 1)) }
    if (e.key === 'Enter' && selectedIdx < count) {
      e.preventDefault()
      if (selectedIdx < answers.length) act(answers[selectedIdx])
      else navigate(filtered[selectedIdx - answers.length])
    }
    // Everything is reachable from the input, so Tab has nowhere useful to go — keep it out of the page behind.
    if (e.key === 'Tab') e.preventDefault()
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-3 pt-3 backdrop-blur-sm sm:pt-[15vh]"
      onClick={() => close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tìm tool"
        className="flex max-h-[70dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface/95 shadow-2xl shadow-black/60 backdrop-blur-xl motion-safe:animate-[palette-in_150ms_ease]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2.5">
          <Search size={15} className="shrink-0 text-fg/60" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0) }}
            onKeyDown={handleKeyDown}
            placeholder="Tìm tool, hoặc gõ 15% * 2tr5"
            role="combobox"
            aria-label="Search tools"
            aria-expanded="true"
            aria-controls={LIST_ID}
            aria-activedescendant={count ? optionId(selectedIdx) : undefined}
            autoComplete="off"
            enterKeyHint="go"
            className="min-w-0 flex-1 bg-transparent py-1.5 font-sans text-sm text-fg outline-none placeholder:text-fg/50"
          />
          <button
            type="button"
            onClick={() => close()}
            aria-label="Đóng"
            className="flex min-h-[32px] items-center rounded border border-border bg-background px-2 font-mono text-xs text-fg/60 hover:text-fg"
          >
            esc
          </button>
        </div>

        {/* Before anything is typed: a few questions the box answers by itself. */}
        {!query && (
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-4 pb-2 pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="shrink-0 text-xs text-fg/60">Gõ thử</span>
            {TRY.map((example) => (
              <button
                key={example}
                type="button"
                tabIndex={-1}
                onClick={() => { setQuery(example); setSelectedIdx(0); inputRef.current?.focus() }}
                className="min-h-[36px] shrink-0 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-fg/80 hover:border-accent/50 hover:text-fg"
              >
                {example}
              </button>
            ))}
          </div>
        )}

        {/* Results */}
        <div id={LIST_ID} role="listbox" aria-label="Tools" className="min-h-0 overflow-y-auto overscroll-contain py-1 sm:max-h-80">
          {answers.map((a: QuickAnswer, idx) => (
            <button
              key={a.kind}
              id={optionId(idx)}
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              tabIndex={-1}
              onClick={() => act(a)}
              onMouseMove={() => { if (idx !== selectedIdx) setSelectedIdx(idx) }}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${idx === selectedIdx ? 'bg-accent/15' : ''}`}
            >
              <AnswerBody answer={a} copied={copiedText === a.copy} />
            </button>
          ))}
          {filtered.map((item, i) => [item, i + answers.length] as const).map(([item, idx]) => (
            <button
              key={item.key}
              id={optionId(idx)}
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              tabIndex={-1}
              onClick={() => navigate(item)}
              onMouseMove={() => { if (idx !== selectedIdx) setSelectedIdx(idx) }}
              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${idx === selectedIdx ? 'bg-accent/15' : ''}`}
            >
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-base text-fg">
                {item.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-sm text-fg">{item.name}</span>
                <span className="block truncate text-xs text-fg/60">{item.description}</span>
              </span>
              <span className={`shrink-0 font-mono text-xs ${CAT_COLORS[item.category]}`}>{item.category}</span>
            </button>
          ))}
          {count === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-fg/70">No tools found for &ldquo;{query}&rdquo;</p>
            </div>
          )}
        </div>

        {/* Footer hints — keyboard only, so not on phones */}
        <div className="hidden shrink-0 gap-5 border-t border-border px-4 py-2 sm:flex">
          {[['↑↓', 'navigate'], ['↵', selectedIdx < answers.length ? (answers[selectedIdx].again ? 'again' : 'copy') : 'open'], ['esc', 'close']].map(([key, label]) => (
            <span key={key} className="flex items-center gap-1.5 text-xs text-fg/60">
              <kbd className="rounded border border-border bg-background px-1 py-0.5 font-mono text-xs">{key}</kbd>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
