'use client'
// "Why we need the camera" sheet, shown once before the browser's own
// permission prompt so a first-time player knows what they're agreeing to
// (and can pick touch instead). Mounted on its own root by camera.ts, because
// the camera is opened from the lobby before the duel screen exists.

import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Sheet } from './sheet'
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS, TAP } from './ui'

function CameraPrimer({ onAnswer }: { onAnswer: (allow: boolean) => void }) {
  const allowRef = useRef<HTMLButtonElement>(null)
  return (
    <Sheet
      icon="📷"
      title="Bật camera để vẽ bằng tay?"
      onClose={() => onAnswer(false)}
      initialFocus={allowRef}
      footer={
        <div className="grid gap-2">
          <button ref={allowRef} type="button" onClick={() => onAnswer(true)} className={`${BTN_PRIMARY} ${FOCUS} ${TAP}`}>
            Bật camera
          </button>
          <button type="button" onClick={() => onAnswer(false)} className={`${BTN_SECONDARY} ${FOCUS} ${TAP}`}>
            Chơi bằng cảm ứng
          </button>
        </div>
      }
    >
      <ul className="mt-1 space-y-2 text-sm leading-relaxed text-fg/80">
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
    </Sheet>
  )
}

/** Show the sheet; resolves true when the player wants the camera. */
export function askCameraPrimer(): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    // Own React root: give its useId()s a prefix so they can't clash with the page's.
    const root = createRoot(host, { identifierPrefix: 'dd-primer-' })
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
