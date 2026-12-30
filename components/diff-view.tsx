'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { changeRuns, foldRows, pairRows, type DiffRow } from '@/lib/diff'

const TONE = {
  same: 'text-fg/70',
  del: 'bg-red-500/10 text-red-200 [[data-theme=light]_&]:text-red-900',
  add: 'bg-green-500/10 text-green-200 [[data-theme=light]_&]:text-green-900',
}
const MARK = {
  same: '',
  del: 'rounded-sm bg-red-500/40 [[data-theme=light]_&]:bg-red-500/30',
  add: 'rounded-sm bg-green-500/35 [[data-theme=light]_&]:bg-green-500/35',
}
const SIGN = { same: ' ', del: '−', add: '+' }
const NAME = { same: '', del: 'Bớt: ', add: 'Thêm: ' }

/** Rows drawn at once; a page with tens of thousands of them stops responding. */
const PAGE = 1500

/** Marks the change the person just jumped to. */
const ACTIVE = 'shadow-[inset_3px_0_0_0_theme(colors.accent.DEFAULT)]'

function Row({ row, change, active }: { row: DiffRow; change?: number; active?: boolean }) {
  return (
    <div data-change={change} className={`flex font-mono text-xs leading-5 ${TONE[row.type]} ${active ? ACTIVE : ''}`}>
      <span aria-hidden className="w-9 shrink-0 select-none pr-1.5 text-right text-fg/45 sm:w-11">{row.a}</span>
      <span aria-hidden className="w-9 shrink-0 select-none border-r border-border pr-1.5 text-right text-fg/45 sm:w-11">{row.b}</span>
      <span aria-hidden className="w-5 shrink-0 select-none text-center">{SIGN[row.type]}</span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap pr-3 [overflow-wrap:anywhere]">
        {NAME[row.type] && <span className="sr-only">{NAME[row.type]}</span>}
        {row.parts.map((p, i) => (p.changed ? <mark key={i} className={`text-inherit ${MARK[row.type]}`}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
      </span>
    </div>
  )
}

/** Half of a side-by-side line: one number, the sign and the text; a hatched gap where the other side has no line. */
function Cell({ row, side }: { row: DiffRow | null; side: 'a' | 'b' }) {
  if (!row) return <div aria-hidden className={`min-w-0 bg-overlay/[0.04] ${side === 'b' ? 'border-l border-border' : ''}`} />
  return (
    <div className={`flex min-w-0 ${TONE[row.type]} ${side === 'b' ? 'border-l border-border' : ''}`}>
      <span aria-hidden className="w-11 shrink-0 select-none border-r border-border pr-1.5 text-right text-fg/45">{side === 'a' ? row.a : row.b}</span>
      <span aria-hidden className="w-5 shrink-0 select-none text-center">{SIGN[row.type]}</span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap pr-3 [overflow-wrap:anywhere]">
        {NAME[row.type] && <span className="sr-only">{NAME[row.type]}</span>}
        {row.parts.map((p, i) => (p.changed ? <mark key={i} className={`text-inherit ${MARK[row.type]}`}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
      </span>
    </div>
  )
}

export interface DiffViewProps {
  rows: DiffRow[]
  /** 'split' puts the old text left and the new text right; needs a wide screen. */
  layout?: 'unified' | 'split'
  /** Shows unchanged stretches too instead of folding them. */
  showAll?: boolean
  /** Scrolls to this change (position in `changeRuns(rows)`); a new `tick` repeats the jump. */
  goTo?: { index: number; tick: number } | null
  /** Height of whatever is stuck to the top of the window, so the change lands below it. */
  scrollOffset?: () => number
}

/** Diff with line numbers; long unchanged parts are folded and open on tap. */
export function DiffView({ rows, layout = 'unified', showAll = false, goTo = null, scrollOffset }: DiffViewProps) {
  const blocks = useMemo(() => foldRows(rows), [rows])
  // First row of each change -> its position among the changes.
  const starts = useMemo(() => {
    const map = new Map<DiffRow, number>()
    changeRuns(rows).forEach((run, n) => map.set(rows[run.start], n))
    return map
  }, [rows])
  const [view, setView] = useState({ rows, open: [] as number[], limit: PAGE })
  // A new comparison starts folded again.
  const { open, limit } = view.rows === rows ? view : { open: [] as number[], limit: PAGE }
  const box = useRef<HTMLDivElement>(null)
  const offset = useRef(scrollOffset)
  useEffect(() => { offset.current = scrollOffset })
  const active = goTo && goTo.index >= 0 ? goTo.index : -1
  const tick = goTo?.tick
  const done = useRef<number | undefined>(undefined)

  useEffect(() => {
    // Only a new request scrolls: opening a folded part must not pull the page back.
    if (active < 0 || tick === done.current) return
    const el = box.current?.querySelector<HTMLElement>(`[data-change="${active}"]`)
    if (!el) {
      // The change is further down than what is drawn so far: draw up to it, then this runs again.
      let before = 0
      let found = false
      for (let i = 0; i < blocks.length && !found; i++) {
        const shown = !blocks[i].hidden || showAll || open.includes(i)
        for (const row of blocks[i].rows) {
          if (starts.get(row) === active) { found = true; break }
          if (shown) before++
        }
      }
      if (found && before >= limit) setView({ rows, open, limit: (Math.floor(before / PAGE) + 1) * PAGE })
      else done.current = tick
      return
    }
    done.current = tick
    const top = el.getBoundingClientRect().top + window.scrollY - (offset.current?.() ?? 0) - 8
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: Math.max(0, top), behavior: calm ? 'auto' : 'smooth' })
  }, [active, tick, limit, blocks, starts, showAll, open, rows])

  let left = limit
  return (
    <div ref={box} className="py-1">
      {blocks.map((block, i) => {
        if (left <= 0) return null
        if (block.hidden && !showAll && !open.includes(i)) {
          return (
            <button
              key={i}
              type="button"
              onClick={() => setView({ rows, open: [...open, i], limit })}
              className={`my-1 min-h-[40px] w-full border-y border-border bg-background px-3 text-xs text-fg/60 transition-colors hover:text-fg ${FOCUS}`}
            >
              Hiện {block.rows.length.toLocaleString('vi-VN')} dòng giống nhau
            </button>
          )
        }
        const shown = block.rows.slice(0, left)
        left -= shown.length
        if (layout === 'split') {
          return pairRows(shown).map((pair) => {
            const change = (pair.left ? starts.get(pair.left) : undefined) ?? (pair.right ? starts.get(pair.right) : undefined)
            return (
              <div key={`${pair.left?.a}-${pair.right?.b}`} data-change={change} className={`grid grid-cols-2 font-mono text-xs leading-5 ${change !== undefined && change === active ? ACTIVE : ''}`}>
                <Cell row={pair.left} side="a" />
                <Cell row={pair.right} side="b" />
              </div>
            )
          })
        }
        return shown.map((row) => {
          const change = starts.get(row)
          return <Row key={`${row.a}-${row.b}`} row={row} change={change} active={change !== undefined && change === active} />
        })
      })}
      {left <= 0 && (
        <button type="button" onClick={() => setView({ rows, open, limit: limit + PAGE })} className={`mt-1 min-h-[44px] w-full border-t border-border text-sm text-accent-soft hover:text-fg ${FOCUS}`}>
          Hiện thêm
        </button>
      )}
    </div>
  )
}
