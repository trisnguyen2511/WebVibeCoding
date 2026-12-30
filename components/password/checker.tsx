'use client'
import { useMemo, useState } from 'react'
import { FIELD, FOCUS, Panel } from '@/components/tool-ui'
import { strength } from '@/lib/password'
import { OFFLINE_RATE, WEAKNESS_TEXT, checkPassword, howLong } from '@/lib/password-check'

const BAR = ['', 'bg-red-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-500']
const WARN = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'

/** A password someone already uses, weighed on the device. Nothing typed here is kept or sent. */
export function PasswordChecker() {
  const [value, setValue] = useState('')
  const [shown, setShown] = useState(false)
  const check = useMemo(() => checkPassword(value), [value])
  const power = check && strength(check.bits)

  return (
    <Panel title="Mật khẩu đang dùng có đủ mạnh?">
      <div className="flex gap-2">
        <input
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Mật khẩu cần kiểm tra"
          placeholder="Gõ thử một mật khẩu"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={128}
          className={`${FIELD} min-w-0 flex-1 font-mono`}
        />
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} className={`min-h-[44px] w-16 shrink-0 rounded-xl border border-border bg-background text-xs text-fg/80 transition-colors hover:border-accent/50 ${FOCUS}`}>{shown ? 'Ẩn' : 'Hiện'}</button>
      </div>

      {check && power ? (
        <div className="mt-4" role="status">
          <div className="grid grid-cols-4 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= power.level ? BAR[power.level] : 'bg-overlay/10'}`} />)}
          </div>
          <p className="mt-2 text-sm font-semibold text-fg">{power.label} <span className="font-mono text-xs font-normal text-fg/60">≈ {Math.round(check.bits)} bit</span></p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="min-w-0 text-fg/70">Lộ dữ liệu, bị dò bằng máy mạnh</dt>
              <dd className="shrink-0 text-right font-mono text-fg">{howLong(check.offline)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="min-w-0 text-fg/70">Bị dò từng lần trên trang đăng nhập</dt>
              <dd className="shrink-0 text-right font-mono text-fg">{howLong(check.online)}</dd>
            </div>
          </dl>
          {/* A strong password built from words is still strong: only explain what makes a weak one weak. */}
          {power.level <= 2 && check.weaknesses.length > 0 && (
            <ul className={`mt-3 space-y-1 text-sm ${WARN}`}>
              {check.weaknesses.map((w) => <li key={w} className="flex gap-2"><span aria-hidden>⚠</span>{WEAKNESS_TEXT[w]}</li>)}
            </ul>
          )}
          {power.level <= 2 && <p className="mt-3 text-sm text-fg/70">Nên đổi sang một mật khẩu tạo ngẫu nhiên ở trên, hoặc một cụm 6 từ: dài mà vẫn nhớ được.</p>}
        </div>
      ) : (
        <p className="mt-3 text-sm text-fg/60">Ước lượng theo cách kẻ gian thật sự dò: thử mật khẩu phổ biến, tên, ngày sinh, dãy phím trước, rồi mới thử từng ký tự.</p>
      )}
      <p className="mt-3 text-xs text-fg/60">Tính ngay trên máy bạn với {(OFFLINE_RATE / 1e9).toLocaleString('vi-VN')} tỷ lần thử mỗi giây. Mật khẩu không được gửi đi hay lưu lại.</p>
    </Panel>
  )
}
