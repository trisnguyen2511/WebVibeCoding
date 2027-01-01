'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Portal } from '@/components/portal'
import { FIELD, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { BRUSHES, EMPTY, holeName, LONG, newId, paint, parOf, toHole, WIDE, type Brush, type Own } from '@/lib/games/ar/golf-own'
import { solveSoftly } from '@/lib/games/ar/golf-solve'
import { GolfMap } from './golf-map'

/** Strokes the machine tries before it calls a hole impossible. */
const TRIES = 5
const BACK = 40

/** Draw a hole with a finger. The machine plays it before it is kept, so that nobody gets one without a way in. */
export function GolfEditor({ from, onClose, onSave }: { from: Own | null; onClose: () => void; onSave: (o: Own) => void }) {
  const [name, setName] = useState(from?.name ?? '')
  const [cells, setCells] = useState(from?.cells ?? EMPTY)
  const [brush, setBrush] = useState<Brush>('tuong')
  const [past, setPast] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const last = useRef(-1)
  const alive = useRef(true)
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    alive.current = true
    const before = document.activeElement
    sheet.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => {
      alive.current = false
      window.removeEventListener('keydown', key)
      if (before instanceof HTMLElement) before.focus()
    }
  }, [onClose])

  const touch = (e: PointerEvent<HTMLDivElement>, first: boolean) => {
    const box = e.currentTarget.getBoundingClientRect()
    // The map has the wall around the field.
    const x = Math.floor(((e.clientX - box.left) / box.width) * (WIDE + 2)) - 1
    const z = Math.floor(((e.clientY - box.top) / box.height) * (LONG + 2)) - 1
    const i = z * WIDE + x
    if (x < 0 || z < 0 || x >= WIDE || z >= LONG || (!first && i === last.current)) return
    last.current = i
    const next = paint(cells, i, brush, first)
    if (next === cells) return
    if (first) setPast([...past.slice(-BACK), cells])
    setNote(null)
    setCells(next)
  }
  const save = async () => {
    setBusy(true)
    setNote(null)
    const own: Own = { id: from?.id ?? newId(), name: holeName(name), cells, par: 3 }
    const way = await solveSoftly(toHole(own), TRIES, () => !alive.current)
    if (!alive.current) return
    setBusy(false)
    if (way) onSave({ ...own, par: parOf(way.length) })
    else setNote(`Máy đánh thử ${TRIES} gậy vẫn chưa vào lỗ. Mở thêm đường cho bóng rồi lưu lại nhé`)
  }
  const now = BRUSHES.find((b) => b.id === brush)
  return (
    <Portal>
      <div ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Vẽ sân gôn" className="fixed inset-0 z-50 flex flex-col bg-background text-fg outline-none" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-center gap-2 border-b border-border p-3">
          <input className={FIELD} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-label="Tên lỗ" placeholder="Tên lỗ" autoComplete="off" />
          <button type="button" onClick={onClose} className={`${SECONDARY} shrink-0`}>Đóng</button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-3">
          <div
            data-testid="field"
            className="h-full max-w-full cursor-crosshair select-none"
            style={{ aspectRatio: `${WIDE + 2} / ${LONG + 2}`, touchAction: 'none' }}
            onPointerDown={(e) => { if (busy) return; e.currentTarget.setPointerCapture(e.pointerId); touch(e, true) }}
            onPointerMove={(e) => { if (!busy && e.buttons) touch(e, false) }}
          >
            <GolfMap hole={toHole({ id: 'x', name: 'đang vẽ', cells, par: 3 })} lines className="pointer-events-none h-full w-full" />
          </div>
        </div>
        <p className="px-4 text-center text-sm text-fg/80" role="status">{note ? <b className="text-fg">{note}</b> : now?.text}</p>
        <div className="grid grid-cols-5 gap-1.5 p-3 sm:mx-auto sm:max-w-md" role="group" aria-label="Chọn ô để vẽ">
          {BRUSHES.map((b) => (
            <button key={b.id} type="button" aria-pressed={brush === b.id} onClick={() => { setBrush(b.id); setNote(null) }} className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${brush === b.id ? 'border-accent bg-accent/15' : 'border-border bg-surface'}`}>
              <Sample brush={b.id} />
              {b.name}
            </button>
          ))}
          <button type="button" disabled={!past.length} onClick={() => { setCells(past[past.length - 1]); setPast(past.slice(0, -1)) }} className="flex min-h-[52px] flex-col items-center justify-center rounded-xl border border-border bg-surface text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-45"><span aria-hidden className="text-xl leading-6">↩</span>Hoàn tác</button>
          <button type="button" disabled={cells === EMPTY} onClick={() => { setPast([...past.slice(-BACK), cells]); setCells(EMPTY) }} className="flex min-h-[52px] flex-col items-center justify-center rounded-xl border border-border bg-surface text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-45"><span aria-hidden className="text-xl leading-6">✕</span>Xoá hết</button>
        </div>
        <div className="px-3 pb-3 sm:mx-auto sm:w-full sm:max-w-md"><button type="button" disabled={busy} onClick={() => void save()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{busy ? 'Máy đang đánh thử…' : 'Đánh thử và lưu'}</button></div>
      </div>
    </Portal>
  )
}

const LOOK: Record<Brush, string> = { co: '.', tuong: '#', goc: 'a', nuoc: 'w', cat: 's', bang: 'i', doc: '^', coc: 'o', cay: 't', ham: '1', coi: 'M', bong: 'T', lo: 'H' }
function Sample({ brush }: { brush: Brush }) {
  const c = LOOK[brush]
  return <GolfMap hole={{ id: 'x', name: '', text: '', par: 1, rows: [c === 'M' ? '.' : c], movers: c === 'M' ? [{ kind: 'bar', at: [0.5, 0.5], long: 0.45, every: 4 }] : undefined }} decorative className="mb-0.5 h-6 w-6 overflow-hidden rounded" />
}
