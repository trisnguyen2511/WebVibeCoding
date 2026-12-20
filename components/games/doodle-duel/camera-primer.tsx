'use client'
// "Why we need the camera" sheet, shown once before the browser's own
// permission prompt so a first-time player knows what they're agreeing to
// (and can pick touch instead). Mounted on its own root by camera.ts, because
// the camera is opened from the lobby before the duel screen exists.

import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F1A]'

function CameraPrimer({ onAnswer }: { onAnswer: (allow: boolean) => void }) {
  const allowRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    allowRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onAnswer(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onAnswer])
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-labelledby="dd-cam-primer-title">
      <div
        className="w-full max-w-sm motion-safe:animate-panel-in rounded-t-3xl border border-[#1A1A2E] bg-[#0F0F1A] p-5 text-[#FAFAFA] shadow-[0_-10px_40px_rgba(124,58,237,0.25)] sm:rounded-3xl"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-accent-soft/40 bg-accent/15 text-4xl" aria-hidden>
          <span className="relative">
            📷
            <span className="absolute -bottom-1 -right-3 text-2xl">✋</span>
          </span>
        </div>
        <h2 id="dd-cam-primer-title" className="text-center font-display text-lg font-bold">
          Bật camera để vẽ bằng tay?
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-white/80">
          <li className="flex gap-2">
            <span aria-hidden>🔒</span>
            <span>Camera chỉ dùng để nhận dạng bàn tay, xử lý ngay trên máy — không ghi hình, không gửi đi đâu.</span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>👆</span>
            <span>
              Trình duyệt sẽ hỏi quyền ngay sau đây — chọn <b className="text-accent-soft">Cho phép</b>.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>📱</span>
            <span>Dựng máy đứng, đưa tay ra trước camera sau, cách khoảng 40–60 cm.</span>
          </li>
        </ul>
        <div className="mt-5 grid gap-2">
          <button
            ref={allowRef}
            onClick={() => onAnswer(true)}
            className={`min-h-12 rounded-xl bg-accent text-sm font-bold shadow-[0_0_20px_rgba(124,58,237,0.55)] active:scale-[0.98] ${FOCUS_RING}`}
          >
            Bật camera
          </button>
          <button onClick={() => onAnswer(false)} className={`min-h-11 rounded-xl border border-[#1A1A2E] bg-white/5 text-sm font-semibold text-white/85 active:scale-[0.98] ${FOCUS_RING}`}>
            Chơi bằng cảm ứng
          </button>
        </div>
      </div>
    </div>
  )
}

/** Show the sheet; resolves true when the player wants the camera. */
export function askCameraPrimer(): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    let answered = false
    const onAnswer = (allow: boolean) => {
      if (answered) return
      answered = true
      // Unmount after this event finishes.
      window.setTimeout(() => {
        root.unmount()
        host.remove()
      }, 0)
      resolve(allow)
    }
    root.render(<CameraPrimer onAnswer={onAnswer} />)
  })
}
