'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { CATEGORY_LABEL, USE_LABEL, getWeapon } from '@/lib/games/doodle-duel/weapons'
import {
  CODEX_FILTERS,
  CodexEntry,
  CodexFilter,
  STATUS_INFO,
  codexEffects,
  codexEntries,
  codexProgress,
  codexRecipes,
  codexStats,
  codexTraits,
  counteredBy,
  filterCodex,
  filterCounts,
  fmtSeconds,
  inPracticeDeck,
  practiceDeckWith,
  qualityRange,
} from '@/lib/games/doodle-duel/codex'
import { CollapseHeader } from './lobby-nav'
import { GlyphPreview } from './glyph-preview'
import { WeaponSoundButton } from './weapon-sound-button'
import { PRACTICE_DECK_MAX } from './practice-deck'
import { BACKDROP_IN, FOCUS, ProgressBar, SHEET_IN, TAP, TEXT_2, TEXT_3 } from './ui'
import { UI_SFX_AREA, useSheetSfx } from './use-ui-sfx'

interface CodexProps {
  /** Section anchor for the lobby jump bar. */
  id: string
  className?: string
  open: boolean
  onToggle: () => void
  /** profile.weapons — how often each item was drawn / made. */
  usage: Readonly<Record<string, number>>
  sound: boolean
  practiceDeck: string[]
  /** "Mang vào trận tập": new deck (the page also switches the opponent to practice). */
  onPracticeDeck: (deck: string[]) => void
  /** "Luyện hình này": open the drawing trainer on this glyph. */
  onTrain: (glyph: GlyphId) => void
}

/** 📖 Kho đồ: every card and Hợp Thể, searchable, with a detail sheet per item. */
export function Codex({ id, className, open, onToggle, usage, sound, practiceDeck, onPracticeDeck, onTrain }: CodexProps) {
  const entries = useMemo(() => codexEntries(usage), [usage])
  const progress = codexProgress(entries)
  const [filter, setFilter] = useState<CodexFilter>('all')
  const [query, setQuery] = useState('')
  const [unusedOnly, setUnusedOnly] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const shown = filterCodex(entries, { filter, query, unusedOnly })
  const counts = filterCounts(entries, query, unusedOnly)
  const active = detail ? entries.find((e) => e.weapon.id === detail) ?? null : null

  return (
    <section id={id} tabIndex={-1} className={className}>
      <CollapseHeader
        open={open}
        onToggle={onToggle}
        controls="dd-codex-list"
        title={`📖 Kho đồ · ${progress.total} món`}
        summary={
          <>
            <span className="font-mono text-accent-soft">
              đã dùng {progress.used}/{progress.total}
            </span>{' '}
            · cách vẽ, chỉ số, khắc chế & 🔊 tiếng từng món
          </>
        }
      />
      {open && (
        <div id="dd-codex-list" className="mt-2">
          <ProgressBar value={progress.used / progress.total} label={`Đã dùng ${progress.used} trên ${progress.total} món`} size="xs" />
          <p className={`mt-1.5 text-[11px] leading-snug ${TEXT_2}`}>
            Chạm một món để xem cách vẽ, chỉ số, hiệu ứng và món khắc chế. Dùng đủ cả kho để mở 🧰 Nhà Sưu Tầm.
          </p>

          {/* Search */}
          <div className="relative mt-2">
            <label htmlFor="dd-codex-search" className="sr-only">
              Tìm món trong kho đồ
            </label>
            <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
              🔍
            </span>
            <input
              id="dd-codex-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm: cau lua, khien, choang…"
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-xl border border-border bg-surface pl-9 pr-11 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xoá tìm kiếm"
                className={`absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-fg ${FOCUS} ${TAP}`}
              >
                ✕
              </button>
            )}
          </div>

          {/* Use-type chips (sideways scroll on a phone) */}
          <div
            role="radiogroup"
            aria-label="Lọc theo kiểu dùng"
            className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {CODEX_FILTERS.map((f) => {
              const on = filter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`${f.label} (${counts[f.id]} món)`}
                  onClick={() => setFilter(f.id)}
                  className={`flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${FOCUS} ${TAP} ${
                    on ? 'border-accent bg-accent/20 text-fg' : `border-border bg-surface ${TEXT_2} hover:border-accent/40`
                  }`}
                >
                  <span aria-hidden>{f.emoji}</span>
                  {f.label}
                  <span className={`font-mono text-[10px] ${on ? 'text-accent-soft' : 'text-muted'}`}>{counts[f.id]}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className={`text-[11px] ${TEXT_3}`} aria-live="polite">
              <span className="font-mono">{shown.length}</span> món
              {query.trim() ? <> khớp “{query.trim()}”</> : null}
            </p>
            <button
              type="button"
              aria-pressed={unusedOnly}
              onClick={() => setUnusedOnly((v) => !v)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold transition ${FOCUS} ${TAP} ${unusedOnly ? 'text-accent-soft' : TEXT_2}`}
            >
              <span
                aria-hidden
                className={`grid h-4 w-4 place-items-center rounded border text-[9px] ${unusedOnly ? 'border-accent bg-accent text-white' : 'border-border'}`}
              >
                {unusedOnly ? '✓' : ''}
              </span>
              Chỉ món chưa dùng
            </button>
          </div>

          {shown.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-dashed border-border p-4 text-center">
              <p className={`text-xs ${TEXT_2}`}>Không có món nào khớp. Thử bỏ dấu hoặc gõ ngắn hơn.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                  setUnusedOnly(false)
                }}
                className={`mt-2 min-h-[44px] rounded-xl border border-border px-4 text-xs font-semibold text-accent-soft hover:border-accent/40 ${FOCUS} ${TAP}`}
              >
                Xem cả kho
              </button>
            </div>
          ) : (
            <ul className="mt-1 grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-6">
              {shown.map((e) => (
                <li key={e.weapon.id}>
                  <CodexTile entry={e} inDeck={inPracticeDeck(practiceDeck, e.weapon)} onOpen={() => setDetail(e.weapon.id)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {active && (
        <CodexSheet
          entry={active}
          sound={sound}
          practiceDeck={practiceDeck}
          onPracticeDeck={onPracticeDeck}
          onTrain={onTrain}
          onOpen={setDetail}
          onClose={() => setDetail(null)}
          isLocked={(wid) => entries.some((x) => x.weapon.id === wid && x.locked)}
        />
      )}
    </section>
  )
}

function CodexTile({ entry, inDeck, onOpen }: { entry: CodexEntry; inDeck: boolean; onOpen: () => void }) {
  const { weapon: w, used, locked, fusion } = entry
  const recipe = codexRecipes(w)[0]
  const label = locked
    ? `Hợp thể chưa mở: ${getWeapon(recipe.parts[0]).name} cộng ${getWeapon(recipe.parts[1]).name}`
    : `${w.name} — ${USE_LABEL[w.use]}${used ? `, đã dùng ${used} lần` : ', chưa dùng'}`
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      aria-haspopup="dialog"
      data-codex-item={w.id}
      className={`relative flex h-full min-h-[118px] w-full flex-col items-center rounded-xl border px-1 pb-1.5 pt-2 text-center transition active:scale-[0.97] motion-reduce:active:scale-100 ${FOCUS} ${TAP} ${
        locked
          ? 'border-dashed border-border bg-transparent'
          : used
            ? `bg-surface hover:border-accent/40 ${fusion ? 'border-accent/40' : 'border-border'}`
            : 'border-dashed border-border bg-surface/60 hover:border-accent/40'
      }`}
    >
      <span
        aria-hidden
        className={`absolute right-1 top-1 rounded-full px-1 font-mono text-[9px] leading-4 ${used ? 'bg-overlay/[0.06] text-accent-soft' : 'text-muted'}`}
      >
        {locked ? '🔒' : used ? `×${used}` : 'mới'}
      </span>
      {fusion && (
        <span aria-hidden className="absolute left-1 top-1 text-[10px]">
          ⚗️
        </span>
      )}
      {inDeck && (
        <span aria-hidden className="absolute bottom-1 right-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-[8px] font-bold text-white" title="Có trong bài luyện tập">
          🎯
        </span>
      )}
      {locked ? (
        <span aria-hidden className="flex h-11 items-center text-lg leading-none">
          {getWeapon(recipe.parts[0]).emoji}
          <span className="mx-0.5 text-[10px] text-muted">+</span>
          {getWeapon(recipe.parts[1]).emoji}
        </span>
      ) : (
        <span aria-hidden className="relative rounded-lg bg-background/70 p-0.5">
          <GlyphPreview glyph={w.glyph} className="h-10 w-10" dim={!used} />
          <span className="absolute -bottom-1 -right-2 text-base leading-none">{w.emoji}</span>
        </span>
      )}
      <span className={`mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight ${used || fusion ? 'text-fg' : TEXT_2}`}>{locked ? '??? bí ẩn' : w.name}</span>
      <span className="mt-auto pt-0.5 font-mono text-[9px] leading-tight text-accent-soft">{locked ? 'chưa mở' : USE_LABEL[w.use]}</span>
    </button>
  )
}

function CodexSheet({
  entry,
  sound,
  practiceDeck,
  onPracticeDeck,
  onTrain,
  onOpen,
  onClose,
  isLocked,
}: {
  entry: CodexEntry
  isLocked: (id: string) => boolean
  sound: boolean
  practiceDeck: string[]
  onPracticeDeck: (deck: string[]) => void
  onTrain: (glyph: GlyphId) => void
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useSheetSfx()
  const { weapon: w, used, locked, fusion } = entry
  const [note, setNote] = useState<string | null>(null)

  // Lock the page, focus the close button, close on Escape, keep Tab inside, give focus back on close.
  useEffect(() => {
    const panel = panelRef.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])'))
      if (items.length === 0) return
      const head = items[0]
      const tail = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === head || !panel.contains(document.activeElement))) {
        e.preventDefault()
        tail.focus()
      } else if (!e.shiftKey && (document.activeElement === tail || !panel.contains(document.activeElement))) {
        e.preventDefault()
        head.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus({ preventScroll: true })
    }
  }, [])

  // Jumping to another item from inside the sheet: back to the top, fresh note.
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 })
    setNote(null)
  }, [w.id])

  const recipes = codexRecipes(w)
  const own = fusion ? recipes[0] : null
  const effects = locked ? [] : codexEffects(w)
  const traits = locked ? [] : codexTraits(w)
  const counters = locked ? [] : counteredBy(w)
  const stats = locked ? [] : codexStats(w)
  const inDeck = inPracticeDeck(practiceDeck, w)
  const deckFull = !inDeck && !fusion && practiceDeck.length >= PRACTICE_DECK_MAX
  const glyph = locked && own ? getWeapon(own.parts[1]).glyph : w.glyph

  const practice = () => {
    const next = practiceDeckWith(practiceDeck, w, PRACTICE_DECK_MAX)
    onPracticeDeck(next)
    const removed = !fusion && inDeck
    setNote(
      removed
        ? `Đã bỏ ${w.name} khỏi bài tập (${next.length}/${PRACTICE_DECK_MAX}).`
        : fusion
          ? `Bài tập giờ chia ${own ? `${getWeapon(own.parts[0]).name} + ${getWeapon(own.parts[1]).name}` : ''} — đối thủ: 🎃 Bù Nhìn. Bấm VÀO TRẬN để thử hợp thể.`
          : `Đã thêm vào bài tập (${next.length}/${PRACTICE_DECK_MAX}) — đối thủ: 🎃 Bù Nhìn. Bấm VÀO TRẬN để tập.`,
    )
  }

  return createPortal(
    <div {...UI_SFX_AREA} className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Đóng chi tiết" tabIndex={-1} onClick={onClose} className={`absolute inset-0 bg-black/60 backdrop-blur-[2px] ${BACKDROP_IN}`} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-codex-title"
        className={`relative max-h-[88dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-b-0 border-border bg-surface px-4 pt-2 shadow-[0_-10px_40px_rgba(0,0,0,0.45)] ${SHEET_IN}`}
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />

        {/* Header */}
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-background text-3xl leading-none">
            {locked ? '❓' : w.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="dd-codex-title" className="font-display text-base font-bold leading-tight text-fg">
              {locked ? 'Hợp thể bí ẩn' : w.name}
            </h2>
            <div className="mt-1 flex flex-wrap gap-1">
              {fusion && <Tag>⚗️ Hợp thể</Tag>}
              {!locked && <Tag>{CATEGORY_LABEL[w.category]}</Tag>}
              {!locked && <Tag>{USE_LABEL[w.use]}</Tag>}
              <Tag mono>{locked ? 'chưa mở' : used ? `đã dùng ×${used}` : 'chưa dùng'}</Tag>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            data-autofocus
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-muted transition hover:text-fg ${FOCUS} ${TAP}`}
          >
            ✕
          </button>
        </div>

        {/* How to draw */}
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-border bg-background/60 p-3">
          <div className="shrink-0 rounded-xl bg-background p-1">
            <GlyphPreview glyph={glyph} className="h-28 w-28" trace />
          </div>
          <div className="min-w-0 flex-1">
            <div className={`text-[11px] uppercase tracking-wide ${TEXT_3}`}>{locked ? 'Vẽ thêm lá' : 'Vẽ hình'}</div>
            <div className="font-display text-sm font-semibold text-fg">{GLYPHS[glyph].label}</div>
            <p className={`mt-1 text-[11px] leading-snug ${TEXT_2}`}>Bắt đầu từ chấm trắng, một nét liền theo mũi tên.</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onTrain(glyph)}
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border px-3 text-[11px] font-semibold text-accent-soft transition hover:border-accent/40 ${FOCUS} ${TAP}`}
              >
                ✏️ Luyện hình này
              </button>
              {!locked && <WeaponSoundButton weaponId={w.id} name={w.name} enabled={sound} />}
            </div>
          </div>
        </div>

        {locked && own ? (
          <p className={`mt-3 text-xs leading-relaxed ${TEXT_2}`}>
            Cầm <b className="text-fg">{getWeapon(own.parts[0]).emoji} {getWeapon(own.parts[0]).name}</b>, vẽ thêm{' '}
            <b className="text-fg">{getWeapon(own.parts[1]).emoji} {getWeapon(own.parts[1]).name}</b> (hoặc ngược lại) để khám phá món này.
          </p>
        ) : (
          <p className={`mt-3 text-xs leading-relaxed ${TEXT_2}`}>
            <span className="font-semibold text-fg">Cách dùng · {USE_LABEL[w.use]}:</span> {w.howTo}
          </p>
        )}

        {/* Stats */}
        {stats.length > 0 && (
          <SheetBlock title="Chỉ số">
            <dl className="grid grid-cols-2 gap-1.5">
              {stats.map((st) => (
                <div key={st.label} className="rounded-xl border border-border bg-background/60 px-2.5 py-2">
                  <dt className={`text-[10px] ${TEXT_3}`}>{st.label}</dt>
                  <dd className="font-mono text-sm font-semibold text-fg">{st.value}</dd>
                  {st.rel !== undefined && (
                    <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-overlay/10">
                      <div className="h-full rounded-full bg-accent-soft" style={{ width: `${Math.max(6, Math.round(st.rel * 100))}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </dl>
            <p className={`mt-1.5 text-[10px] ${TEXT_3}`}>
              Vẽ càng đẹp càng mạnh: <span className="font-mono text-accent-soft">{qualityRange()}</span> · vạch = so với món mạnh nhất kho
            </p>
          </SheetBlock>
        )}

        {/* Status effects */}
        {effects.length > 0 && (
          <SheetBlock title="Hiệu ứng">
            <ul className="space-y-1.5">
              {effects.map((e) => {
                const info = STATUS_INFO[e.id]
                return (
                  <li key={`${e.id}-${e.on}`} className="rounded-xl border border-border bg-background/60 px-2.5 py-2">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-fg">
                      <span aria-hidden>{info.emoji}</span>
                      {info.name}
                      <span className={`font-normal ${TEXT_3}`}>
                        · {e.on === 'enemy' ? 'đối thủ bị' : 'bạn được'} {e.when}
                      </span>
                      <span className="ml-auto font-mono text-[11px] text-accent-soft">{fmtSeconds(e.durationMs)}</span>
                    </div>
                    <p className={`mt-0.5 text-[11px] leading-snug ${TEXT_2}`}>{info.desc}</p>
                  </li>
                )
              })}
            </ul>
          </SheetBlock>
        )}

        {traits.length > 0 && (
          <SheetBlock title="Đặc tính">
            <ul className={`space-y-1 text-[11px] leading-snug ${TEXT_2}`}>
              {traits.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </SheetBlock>
        )}

        {/* Counters */}
        {counters.length > 0 && (
          <SheetBlock title="Khắc chế bởi…">
            <ul className="space-y-2">
              {counters.map((c) => (
                <li key={c.why}>
                  <div className={`text-[11px] ${TEXT_2}`}>{c.why}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {c.ids.map((cid) => (
                      <ItemChip key={cid} id={cid} onOpen={onOpen} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </SheetBlock>
        )}

        {/* Fusion */}
        {recipes.length > 0 && (
          <SheetBlock title={fusion ? 'Công thức' : 'Hợp thể với'}>
            <ul className="space-y-1.5">
              {recipes.map((r) => {
                const result = getWeapon(r.result)
                return (
                  <li key={r.result} className="flex flex-wrap items-center gap-1 text-[11px] text-muted">
                    <ItemChip id={r.parts[0]} onOpen={onOpen} />
                    <span aria-hidden>+</span>
                    <ItemChip id={r.parts[1]} onOpen={onOpen} />
                    <span aria-hidden>→</span>
                    {fusion ? (
                      <span className="font-semibold text-fg">{locked ? '❓ ???' : `${result.emoji} ${result.name}`}</span>
                    ) : (
                      <ItemChip id={r.result} onOpen={onOpen} hidden={isLocked(r.result)} />
                    )}
                  </li>
                )
              })}
            </ul>
            <p className={`mt-1.5 text-[10px] ${TEXT_3}`}>Đang cầm một món, vẽ lá “bạn đôi” của nó → hai món nhập làm một.</p>
          </SheetBlock>
        )}

        {/* Practice */}
        <div className="mt-4">
          <button
            type="button"
            onClick={practice}
            disabled={deckFull}
            className={`min-h-[48px] w-full rounded-2xl font-display text-sm font-bold transition active:scale-[0.98] motion-reduce:active:scale-100 ${FOCUS} ${TAP} ${
              deckFull
                ? 'cursor-not-allowed border border-dashed border-border text-muted'
                : inDeck && !fusion
                  ? 'border border-border text-fg hover:border-accent/40'
                  : 'bg-accent text-white'
            }`}
          >
            {deckFull
              ? `Bài tập đã đủ ${PRACTICE_DECK_MAX} món`
              : fusion
                ? inDeck
                  ? '⚗️ Công thức đã ở trong bài tập ✓'
                  : '⚗️ Tập thử công thức này'
                : inDeck
                  ? '✓ Có trong bài tập · bỏ ra'
                  : '🎯 Mang vào trận tập'}
          </button>
          <p role="status" className="mt-1.5 min-h-[16px] text-center text-[11px] text-accent-soft">
            {note}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Tag({ children, mono = false }: { children: React.ReactNode; mono?: boolean }) {
  return <span className={`rounded-full bg-overlay/[0.06] px-2 py-0.5 text-[10px] ${mono ? 'font-mono text-accent-soft' : TEXT_2}`}>{children}</span>
}

function SheetBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className={`mb-1.5 text-[11px] font-semibold uppercase tracking-wide ${TEXT_3}`}>{title}</h3>
      {children}
    </section>
  )
}

/** A tappable item reference inside the sheet — opens that item's details. */
function ItemChip({ id, onOpen, hidden = false }: { id: string; onOpen: (id: string) => void; hidden?: boolean }) {
  const w = getWeapon(id)
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      aria-label={hidden ? 'Hợp thể chưa mở — xem công thức' : `Xem ${w.name}`}
      className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border border-border bg-background/60 px-2.5 text-[11px] font-semibold text-fg transition hover:border-accent/40 ${FOCUS} ${TAP}`}
    >
      <span aria-hidden>{hidden ? '❓' : w.emoji}</span>
      {hidden ? '???' : w.name}
    </button>
  )
}
