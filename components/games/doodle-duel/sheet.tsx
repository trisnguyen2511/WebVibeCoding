'use client'
// <Sheet> — the one bottom sheet / full-screen dialog every lobby panel uses, so
// they all look, sound and behave the same: portalled to <body>, aria-modal with a
// labelled title, focus moved in / trapped / handed back, Escape + backdrop +
// swipe-down on the handle close it, the page behind stops scrolling (counted, so
// stacked sheets work), iOS safe-area padding, motion-safe slide / fade, one
// open / close whoosh, a scrolling body and an optional footer pinned at the bottom.

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { isTopModal, lockBodyScroll, shouldSwipeClose, tabbables, trapTarget } from './sheet-a11y'
import { BACKDROP_IN, FOCUS, SHEET_IN, TAP, TEXT_2 } from './ui'
import { UI_SFX_AREA, useSheetSfx } from './use-ui-sfx'

export interface SheetProps {
  /** Heading text (becomes the dialog's accessible name). */
  title: ReactNode
  /** Emoji / glyph shown in a tile before the title (decorative). */
  icon?: ReactNode
  /** One line under the title; read out as the dialog's description. */
  description?: ReactNode
  /** Extra chips / tags under the title (not part of the description). */
  meta?: ReactNode
  /** Scrolling body (may be left out for a short yes / no question). */
  children?: ReactNode
  /** Actions pinned under the scrolling body (stays visible on long content). */
  footer?: ReactNode
  onClose: () => void
  /** 'sheet' = bottom sheet over a dimmed page; 'full' = covers the whole screen. */
  variant?: 'sheet' | 'full'
  /** 'alertdialog' for a yes / no question. */
  role?: 'dialog' | 'alertdialog'
  /** Hide the ✕ (an alert dialog whose footer already has the answers). */
  hideClose?: boolean
  /** What gets focus on open (default: the ✕, else the first control, else the panel). */
  initialFocus?: RefObject<HTMLElement> | ((panel: HTMLElement) => HTMLElement | null | undefined)
  /** Change it to scroll the body back to the top (e.g. jumping to another item). */
  scrollKey?: string | number
  /** Classes for the scrolling body (spacing between blocks etc.). */
  bodyClassName?: string
}

const SAFE_BOTTOM = 'max(16px, env(safe-area-inset-bottom))'
const SAFE_BOTTOM_FOOTER = 'max(12px, env(safe-area-inset-bottom))'

export function Sheet({
  title,
  icon,
  description,
  meta,
  children,
  footer,
  onClose,
  variant = 'sheet',
  role = 'dialog',
  hideClose = false,
  initialFocus,
  scrollKey,
  bodyClassName = '',
}: SheetProps) {
  const id = useId()
  const titleId = `${id}-title`
  const descId = `${id}-desc`
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const focusRef = useRef(initialFocus)
  focusRef.current = initialFocus
  // Whoever had focus when the sheet opened gets it back when it closes.
  const openerRef = useRef<HTMLElement | null | undefined>(undefined)
  if (openerRef.current === undefined && typeof document !== 'undefined') {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }
  const [scrolled, setScrolled] = useState(false)
  useSheetSfx()

  // Scroll lock, first focus, Escape, Tab trap, focus return.
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const unlock = lockBodyScroll()
    const want = focusRef.current
    const first = (typeof want === 'function' ? want(panel) : want?.current) ?? closeBtnRef.current ?? tabbables(panel)[0] ?? panel
    first.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || !isTopModal(panel)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = tabbables(panel)
      if (items.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const at = items.indexOf(document.activeElement as HTMLElement)
      const to = trapTarget(items.length, at, e.shiftKey)
      if (to !== null) {
        e.preventDefault()
        items[to].focus()
      }
    }
    // Focus that wanders out (a click on the page behind, a stray script) comes back in.
    const onFocusIn = (e: FocusEvent) => {
      if (!isTopModal(panel) || !(e.target instanceof Node) || panel.contains(e.target)) return
      ;(tabbables(panel)[0] ?? panel).focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocusIn)
      unlock()
      const opener = openerRef.current
      if (opener && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (scrollKey === undefined) return
    bodyRef.current?.scrollTo({ top: 0 })
  }, [scrollKey])

  // Swipe down on the handle / header to close (the handle is a real affordance).
  const drag = useRef<{ id: number; y: number; t: number; dy: number } | null>(null)
  const onDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (variant !== 'sheet' || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (e.target instanceof Element && e.target.closest('button, a, input')) return
    drag.current = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const panel = panelRef.current
    if (!d || d.id !== e.pointerId || !panel) return
    d.dy = Math.max(0, e.clientY - d.y)
    panel.style.transition = 'none'
    panel.style.transform = d.dy > 0 ? `translateY(${d.dy}px)` : ''
  }
  const onDragEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const panel = panelRef.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (shouldSwipeClose(d.dy, performance.now() - d.t)) {
      closeRef.current()
      return
    }
    if (panel) {
      panel.style.transition = 'transform 180ms ease-out'
      panel.style.transform = ''
    }
  }

  if (typeof document === 'undefined') return null

  const full = variant === 'full'
  const header = (
    <div
      onPointerDown={onDragStart}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
      className={`shrink-0 border-b px-4 pb-3 transition-colors ${scrolled ? 'border-border' : 'border-transparent'} ${full ? 'pt-3' : 'touch-none pt-2'}`}
    >
      {!full && <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-fg/20" />}
      <div className="flex items-start gap-3">
        {icon !== undefined && (
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-overlay/[0.06] text-2xl leading-none">
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1 self-center">
          <h2 id={titleId} className="font-display text-base font-bold leading-tight text-fg">
            {title}
          </h2>
          {description !== undefined && (
            <p id={descId} className={`mt-0.5 text-xs leading-snug ${TEXT_2}`}>
              {description}
            </p>
          )}
          {meta !== undefined && <div className="mt-1.5">{meta}</div>}
        </div>
        {!hideClose && (
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-base text-fg/70 transition hover:text-fg ${FOCUS} ${TAP}`}
          >
            <span aria-hidden>✕</span>
          </button>
        )}
      </div>
    </div>
  )

  const body = children !== undefined && children !== null && (
    <div
      ref={bodyRef}
      onScroll={(e) => {
        const s = e.currentTarget.scrollTop > 2
        if (s !== scrolled) setScrolled(s)
      }}
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 ${footer ? 'pb-4' : ''} ${bodyClassName}`}
      style={footer ? undefined : { paddingBottom: SAFE_BOTTOM }}
    >
      {children}
    </div>
  )

  const foot = footer && (
    <div className={`shrink-0 border-t border-border px-4 pt-3 ${full ? 'bg-background' : 'bg-surface'}`} style={{ paddingBottom: SAFE_BOTTOM_FOOTER }}>
      {footer}
    </div>
  )

  const a11y = {
    role,
    'aria-modal': true,
    'aria-labelledby': titleId,
    'aria-describedby': description !== undefined ? descId : undefined,
    tabIndex: -1,
  } as const

  return createPortal(
    full ? (
      <div {...UI_SFX_AREA} ref={panelRef} {...a11y} className={`fixed inset-0 z-[60] bg-background text-fg outline-none ${BACKDROP_IN}`} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex h-full w-full max-w-lg flex-col">
          {header}
          {body}
          {foot}
        </div>
      </div>
    ) : (
      <div {...UI_SFX_AREA} className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
        <div aria-hidden onClick={onClose} className={`absolute inset-0 bg-black/60 backdrop-blur-[2px] ${BACKDROP_IN}`} />
        <div
          ref={panelRef}
          {...a11y}
          className={`relative flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-b-0 border-border bg-surface text-fg shadow-[0_-10px_40px_rgba(0,0,0,0.45)] outline-none sm:max-h-[85dvh] sm:rounded-3xl sm:border-b ${SHEET_IN}`}
        >
          {header}
          {body}
          {foot}
        </div>
      </div>
    ),
    document.body,
  )
}
