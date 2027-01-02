'use client'
import { useState } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { cellsOfPlan, clockOf, loadPlans, modelOfDay, MODELS, type Model, type Todo } from '@/lib/games/ar/blueprint'
import { cx, HoldButton } from './camera'
import { HousePicture } from './house-picture'

const pictures = new Map<string, ReturnType<typeof cellsOfPlan>>()
const pictureOf = (m: Model) => {
  const old = pictures.get(m.id)
  if (old) return old
  const blocks = cellsOfPlan({ id: m.id, turn: 0, at: [0, 0, 0] })
  pictures.set(m.id, blocks)
  return blocks
}

/** Which one to build. */
export function PlanSheet({ onPick, onClose }: { onPick: (m: Model) => void; onClose: () => void }) {
  const [{ best }] = useState(loadPlans)
  const [today] = useState(() => modelOfDay().id)
  return (
    <div className="absolute inset-0 z-20 flex items-end bg-black/50 sm:items-center sm:justify-center" onClick={onClose}>
      <div role="dialog" aria-label="Chọn bản vẽ" className="max-h-[85dvh] w-full space-y-4 overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 text-fg sm:max-w-md sm:rounded-3xl" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))', touchAction: 'pan-y' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Xây theo bản vẽ</h2>
          <button type="button" onClick={onClose} className={SECONDARY}>Đóng</button>
        </div>
        <p className="text-sm text-fg/80">Bản vẽ hiện mờ giữa phòng. Đi quanh nó, ngắm vào chỗ còn thiếu rồi giữ nút Xây. Khỏi chọn khối, bản vẽ tự chọn.</p>
        <div className="grid grid-cols-2 gap-2.5">
          {[...MODELS].sort((a, b) => Number(b.id === today) - Number(a.id === today)).map((m) => (
            <button key={m.id} type="button" onClick={() => onPick(m)} className={cx('rounded-2xl border border-border bg-background p-2.5 text-center', FOCUS)}>
              <HousePicture blocks={pictureOf(m)} className="mx-auto h-24 w-24" />
              <span className="mt-1.5 block text-sm font-semibold">{m.id === today && <><span aria-hidden>📅 </span><span className="sr-only">Bản vẽ hôm nay: </span></>}{m.name}</span>
              <span className="block font-mono text-xs text-fg/75">{m.blocks.length} khối{best[m.id] ? ` · ✓ ${clockOf(best[m.id])}` : ''}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** While it is being built: how far it is, and one large button. */
export function PlanBar({ model, todo, place, take, onPlace, onTake, onStop }: { model: Model; todo: Todo; place: boolean; take: boolean; onPlace: () => void; onTake: () => void; onStop: () => void }) {
  const done = todo.total - todo.left
  return (
    <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-end [@media(max-height:500px)]:justify-between [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:space-y-0" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <div className="mx-auto max-w-sm rounded-2xl border border-white/20 bg-black/60 px-4 py-2.5 [@media(max-height:500px)]:mx-0 [@media(max-height:500px)]:w-64">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="truncate font-semibold"><span aria-hidden>{model.icon}</span> {model.name}</span>
          <span className="shrink-0 font-mono text-xs">Lớp {Math.min(todo.layers, todo.layer + 1)}/{todo.layers} · còn {todo.now.length}</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/20 p-0.5" role="progressbar" aria-label="Đã xây" aria-valuemin={0} aria-valuemax={todo.total} aria-valuenow={done}><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.max(3, (done / todo.total) * 100)}%` }} /></div>
      </div>
      <div className="flex items-center justify-center gap-5">
        <HoldButton label="Phá khối" disabled={!take} onAct={onTake} className="h-16 w-16 bg-black/60 text-sm">Phá</HoldButton>
        <HoldButton label="Xây theo bản vẽ" disabled={!place} onAct={onPlace} every={110} className="h-24 w-24 bg-accent text-xl">Xây</HoldButton>
        <button type="button" onClick={onStop} aria-label="Cất bản vẽ" className={cx('h-16 w-16 rounded-full border border-white/25 bg-black/60 text-sm font-semibold', FOCUS)}>Cất</button>
      </div>
    </div>
  )
}

export function PlanDone({ model, seconds, record, onMore, onGrow, onClose }: { model: Model; seconds: number; record: boolean; onMore: () => void; onGrow: () => void; onClose: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <div role="dialog" aria-label="Xây xong" className="w-full max-w-sm rounded-3xl border border-border bg-surface p-5 text-center text-fg">
        <p className="font-display text-2xl font-semibold"><span aria-hidden>{model.icon}</span> {model.name} xong rồi!</p>
        <p className="mt-1 font-mono text-sm text-fg/80">{model.blocks.length} khối · {clockOf(seconds)}{record ? ' · nhanh nhất từ trước tới nay' : ''}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onMore} className={cx(PRIMARY, 'col-span-2 min-h-[48px]')}>Bản vẽ khác</button>
          <button type="button" onClick={onGrow} className={SECONDARY}>Xem nó tự mọc</button>
          <button type="button" onClick={onClose} className={SECONDARY}>Đứng ngắm</button>
        </div>
      </div>
    </div>
  )
}
