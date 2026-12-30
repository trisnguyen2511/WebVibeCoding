'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pin } from 'lucide-react'
import { ToolCategory } from '@/lib/tools-registry'
import { getSlugVisitOrder } from '@/lib/tool-history'
import { getPinned, togglePinned } from '@/lib/pinned-tools'
import { NESTED_ITEMS, TOOL_ITEMS, freshTag, rankBy, searchItems, toolsFor, type SearchItem } from '@/lib/tool-search'
import { AnswerBody, QuickExamples, useQuickAnswers } from './quick-answers'

const CATEGORIES: { label: string; value: ToolCategory | 'all'; icon: string }[] = [
  { label: 'All', value: 'all', icon: '◈' },
  { label: 'Utility', value: 'utility', icon: '🔧' },
  { label: 'Dev', value: 'dev', icon: '💻' },
  { label: 'Crypto', value: 'crypto', icon: '🔐' },
  { label: 'Media', value: 'media', icon: '🎬' },
  { label: 'Productivity', value: 'productivity', icon: '⚡' },
  { label: 'Game', value: 'game', icon: '🎮' },
  { label: 'Social', value: 'social', icon: '💬' },
]

// The -400 text shades are for dark surfaces; light theme needs the -700 ones to be readable.
const CAT_STYLES: Record<ToolCategory | 'all', { pill: string; glow: string; bar: string }> = {
  all:          { pill: 'border-accent/30 bg-accent/10 text-accent-soft', glow: 'shadow-accent/10', bar: 'from-accent to-accent-soft' },
  utility:      { pill: 'border-blue-500/30 bg-blue-500/10 text-blue-400 [[data-theme=light]_&]:text-blue-700', glow: 'shadow-blue-500/10', bar: 'from-blue-500 to-blue-400' },
  dev:          { pill: 'border-violet-500/30 bg-violet-500/10 text-violet-400 [[data-theme=light]_&]:text-violet-700', glow: 'shadow-violet-500/10', bar: 'from-violet-500 to-violet-400' },
  crypto:       { pill: 'border-amber-500/30 bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700', glow: 'shadow-amber-500/10', bar: 'from-amber-500 to-amber-400' },
  media:        { pill: 'border-pink-500/30 bg-pink-500/10 text-pink-400 [[data-theme=light]_&]:text-pink-700', glow: 'shadow-pink-500/10', bar: 'from-pink-500 to-pink-400' },
  productivity: { pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 [[data-theme=light]_&]:text-emerald-700', glow: 'shadow-emerald-500/10', bar: 'from-emerald-500 to-emerald-400' },
  game:         { pill: 'border-orange-500/30 bg-orange-500/10 text-orange-400 [[data-theme=light]_&]:text-orange-700', glow: 'shadow-orange-500/10', bar: 'from-orange-500 to-orange-400' },
  social:       { pill: 'border-rose-500/30 bg-rose-500/10 text-rose-400 [[data-theme=light]_&]:text-rose-700', glow: 'shadow-rose-500/10', bar: 'from-rose-500 to-rose-400' },
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'

export function SearchableToolGrid() {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ToolCategory | 'all'>('all')
  // Both start empty (server-rendered order) and fill in after mount — they
  // only live in localStorage, so reading them during SSR would cause a
  // hydration mismatch.
  const [visitOrder, setVisitOrder] = useState<string[]>([])
  const [pinned, setPinned] = useState<string[]>([])

  // Zero until mounted: the page is built ahead of time and cannot know the day.
  const [now, setNow] = useState(0)

  useEffect(() => {
    setVisitOrder(getSlugVisitOrder())
    setPinned(getPinned())
    setNow(Date.now())
  }, [])

  const searching = query.trim() !== ''
  const { answers, copiedText, act } = useQuickAnswers(query)
  const [examples, setExamples] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const filtered = useMemo(() => {
    const pool = (searching ? [...TOOL_ITEMS, ...NESTED_ITEMS] : TOOL_ITEMS)
      .filter((t) => category === 'all' || t.category === category)
    // Pinned first, then most recently used, then registry order.
    const ranked = rankBy(rankBy(pool, visitOrder), pinned)
    const found = searchItems(ranked, query)
    return found.length > 0 ? found : toolsFor(answers)
  }, [query, searching, category, visitOrder, pinned, answers])

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Search input */}
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg/60">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && searching) {
              if (answers[0]) act(answers[0])
              else if (filtered[0]) router.push(filtered[0].href)
            }
            if (e.key === 'Escape') setQuery('')
          }}
          placeholder="Tìm tool, hoặc gõ 15% * 2tr5"
          aria-label="Search tools"
          enterKeyHint="go"
          className="w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-12 text-sm text-fg outline-none transition-all placeholder:text-fg/50 focus:border-accent focus:ring-1 focus:ring-accent/15"
        />
        {!query && (
          <button
            type="button"
            aria-label="Xem ô tìm kiếm trả lời được gì"
            title="Gõ là có câu trả lời"
            onClick={() => setExamples(true)}
            className={`absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg font-mono text-sm text-accent-soft transition-colors hover:bg-accent/10 ${FOCUS}`}
          >
            ?
          </button>
        )}
        {examples && (
          <QuickExamples
            onClose={() => setExamples(false)}
            onPick={(example) => { setExamples(false); setQuery(example); requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true })) }}
          />
        )}
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className={`absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-xs text-fg/60 transition-colors hover:text-fg ${FOCUS}`}
          >
            ✕
          </button>
        )}
      </div>

      {answers.length > 0 && (
        <div className="space-y-2">
          {answers.map((a) => (
            <button key={a.kind} type="button" onClick={() => act(a)} className={`flex w-full items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-3 text-left transition-colors hover:border-accent ${FOCUS}`}>
              <AnswerBody answer={a} copied={copiedText === a.copy} />
            </button>
          ))}
        </div>
      )}

      {/* Category filters — one swipeable row on phones, wrapped from sm up */}
      <div
        role="group"
        aria-label="Filter by category"
        className="-mx-6 flex gap-2 overflow-x-auto px-6 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {CATEGORIES.map((cat) => {
          const isActive = category === cat.value
          return (
            <button
              key={cat.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => setCategory(cat.value)}
              className={`flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${FOCUS} ${
                isActive ? CAT_STYLES[cat.value].pill : 'border-border bg-surface text-fg/70 hover:text-fg'
              }`}
            >
              <span aria-hidden>{cat.icon}</span>
              {cat.label}
            </button>
          )
        })}
      </div>

      <p role="status" className="sr-only">{searching || category !== 'all' ? `${filtered.length} tools found` : ''}</p>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="py-20 text-center">
          <div aria-hidden className="mb-4 text-5xl opacity-40">⊘</div>
          <p className="text-sm text-fg/70">
            No tools found{query ? ` for "${query}"` : ''}
          </p>
          <button
            type="button"
            onClick={() => { setQuery(''); setCategory('all') }}
            className={`mt-3 min-h-[36px] rounded-lg px-3 text-xs text-accent-soft hover:underline ${FOCUS}`}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {filtered.map((item) => (
            <ToolCard
              key={item.key}
              item={item}
              tag={now ? freshTag(item, now) : null}
              pinned={pinned.includes(item.key)}
              onTogglePin={() => setPinned(togglePinned(item.key))}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ToolCard({ item, tag, pinned, onTogglePin }: { item: SearchItem; tag: string | null; pinned: boolean; onTogglePin: () => void }) {
  const styles = CAT_STYLES[item.category]
  return (
    <div className="group relative">
      <Link
        href={item.href}
        className={`relative flex h-full items-center gap-3.5 overflow-hidden rounded-xl border bg-surface py-3 pl-3.5 pr-12 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg motion-reduce:hover:translate-y-0 sm:flex-col sm:items-stretch sm:gap-4 sm:p-5 ${pinned ? 'border-accent/40' : 'border-border'} ${styles.glow} ${FOCUS}`}
      >
        {/* Top gradient accent line (appears on hover) */}
        <span aria-hidden className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r opacity-0 transition-opacity duration-200 group-hover:opacity-100 ${styles.bar}`} />

        <span className="flex min-w-0 flex-1 items-center gap-3.5 sm:items-start sm:gap-4">
          <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xl ${styles.pill}`}>
            {item.icon}
          </span>
          <span className="min-w-0 flex-1 sm:pr-7">
            <span className="block font-display font-semibold leading-tight text-fg">
              {item.name}
              {tag && <span className="ml-2 inline-block rounded-md border border-accent/40 bg-accent/15 px-1.5 py-0.5 align-middle font-sans text-[10px] font-semibold uppercase leading-none tracking-wide text-accent-soft">{tag}</span>}
            </span>
            <span className="mt-0.5 line-clamp-1 text-[13px] leading-snug text-fg/60 sm:mt-1 sm:line-clamp-3 sm:text-sm">{item.description}</span>
          </span>
        </span>

        <span className="hidden sm:block">
          <span className={`rounded-md border px-1.5 py-0.5 font-mono text-xs ${styles.pill}`}>{item.category}</span>
        </span>
      </Link>

      {/* Sibling of the link, not a child — a button inside a link is invalid and unreachable for screen readers */}
      <button
        type="button"
        onClick={onTogglePin}
        aria-pressed={pinned}
        aria-label={pinned ? `Bỏ ghim ${item.name}` : `Ghim ${item.name} lên đầu`}
        title={pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
        className={`absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg transition-all sm:right-2 sm:top-2 sm:translate-y-0 ${FOCUS} ${
          pinned
            ? 'text-accent-soft'
            : 'text-fg/30 hover:text-fg sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:sm:opacity-100'
        }`}
      >
        <Pin size={15} fill={pinned ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
