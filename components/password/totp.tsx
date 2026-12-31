'use client'
import { useEffect, useMemo, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { Chip, FIELD, FOCUS, PRIMARY, Panel, QUIET } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  ALGORITHMS, DEFAULT_TOTP, DIGITS, PERIODS, buildOtpauth, decodeBase32, groupCode, looksLikeOtpauth, parseOtpauth, randomSecret, secondsLeft, stepAt, totp,
  type TotpOptions,
} from '@/lib/totp'

const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const WARN = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'
const RING = 2 * Math.PI * 24
const TEST_ISSUER = 'WebVibeCoding'
const TEST_ACCOUNT = 'khoa-test'

interface Codes { key: Uint8Array; options: string; step: number; current: string; next: string; previous: string }

const two = (n: number) => String(n).padStart(2, '0')
function clockText(ms: number): string {
  const d = new Date(ms)
  const offset = -d.getTimezoneOffset()
  const zone = `UTC${offset < 0 ? '−' : '+'}${Math.floor(Math.abs(offset) / 60)}${offset % 60 ? `:${two(Math.abs(offset) % 60)}` : ''}`
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${zone}`
}

/** A long value on its own line (a link does not fit beside a label on a phone), with its copy button. */
function CopyBlock({ label, value, copyText }: { label: string; value: string; copyText: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className="pt-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-fg/60">{label}</span>
        <button type="button" onClick={() => void copy(copyText)} aria-label={`Copy ${label.toLowerCase()}`} className={`${QUIET} -mr-2 shrink-0`}>{copied ? 'Đã copy' : 'Copy'}</button>
      </div>
      <p className="break-all pb-2.5 font-mono text-sm text-fg">{value}</p>
    </div>
  )
}

/** The current authenticator code for a test secret. The secret stays in this component's memory only. */
export function TotpBench() {
  const [text, setText] = useState('')
  const [shown, setShown] = useState(false)
  const [options, setOptions] = useState<TotpOptions>(DEFAULT_TOTP)
  const [linkError, setLinkError] = useState('')
  const [from, setFrom] = useState('')
  const [generated, setGenerated] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const [codes, setCodes] = useState<Codes | null>(null)
  const [failure, setFailure] = useState('')
  const { copied, copy } = useCopyToClipboard()

  const decoded = useMemo(() => (text.trim() && !linkError ? decodeBase32(text) : null), [text, linkError])
  const key = decoded?.ok ? decoded.bytes : null
  const error = linkError || (decoded && !decoded.ok ? decoded.error : '') || failure
  const { algorithm, digits, period } = options
  const optionsKey = `${algorithm}/${digits}/${period}`
  const step = now === null ? null : stepAt(now, period)
  const running = key !== null

  // One tick per second, lined up with the device clock; nothing runs while the tab is hidden or there is no key.
  useEffect(() => {
    if (!running) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = () => {
      const t = Date.now()
      setNow(t)
      timer = setTimeout(tick, 1000 - (t % 1000) + 15)
    }
    const sync = () => {
      clearTimeout(timer)
      timer = undefined
      if (document.visibilityState === 'visible') tick()
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', sync) }
  }, [running])

  useEffect(() => {
    if (!key || step === null) return
    let live = true
    const at = step * period * 1000
    const o: TotpOptions = { algorithm, digits, period }
    Promise.all([totp(key, at, o), totp(key, at, o, 1), totp(key, at, o, -1)])
      .then(([current, next, previous]) => { if (live) { setCodes({ key, options: `${algorithm}/${digits}/${period}`, step, current, next, previous }); setFailure('') } })
      .catch((e: unknown) => { if (live) { setCodes(null); setFailure(e instanceof Error ? e.message : 'Không tính được mã.') } })
    return () => { live = false }
  }, [key, step, algorithm, digits, period])

  function type(value: string) {
    setGenerated(false)
    setFailure('')
    if (!looksLikeOtpauth(value)) { setText(value); setLinkError(''); setFrom(''); return }
    const link = parseOtpauth(value)
    if (!link.ok) { setText(value); setLinkError(link.error); setFrom(''); return }
    const { secret, issuer, account, ...rest } = link.account
    setText(secret)
    setOptions(rest)
    setLinkError('')
    setFrom([issuer, account].filter(Boolean).join(' · ') || 'không có tên')
  }

  function generate() {
    setText(randomSecret())
    setLinkError('')
    setFailure('')
    setFrom('')
    setGenerated(true)
  }

  // Right at a boundary the next code is already known, so the display never blanks while the new one is computed.
  const fresh = codes && key && codes.key === key && codes.options === optionsKey ? codes : null
  const rolled = fresh !== null && step !== null && fresh.step === step - 1
  const current = fresh && (fresh.step === step ? fresh.current : rolled ? fresh.next : null)
  const exact = fresh !== null && fresh.step === step ? fresh : null
  const left = key && now !== null ? secondsLeft(now, period) : null
  const secret = key ? text.replace(/[\s=]/g, '').toUpperCase() : ''
  const link = generated && secret ? buildOtpauth({ secret, issuer: TEST_ISSUER, account: TEST_ACCOUNT, algorithm, digits, period }) : ''
  const blank = digits === 6 ? '––– –––' : '–––– ––––'

  return (
    <Panel title="Mã 2FA cho khoá test" aside={<button type="button" onClick={generate} className={`${QUIET} shrink-0 border border-border`}>Tạo khoá test</button>}>
      <p className="mb-3 text-sm text-fg/70">Xem mã 6 số của ứng dụng xác thực (TOTP) ngay tại đây khi test đăng nhập hai lớp. Dùng cho khoá test; khoá thật của bạn nên ở trong ứng dụng xác thực.</p>

      <div className="flex gap-2">
        <input
          type={shown ? 'text' : 'password'}
          value={text}
          onChange={(e) => type(e.target.value)}
          aria-label="Khoá bí mật Base32 hoặc link otpauth"
          aria-invalid={error ? true : undefined}
          placeholder="Dán khoá Base32 hoặc link otpauth://"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={4096}
          className={`${FIELD} min-w-0 flex-1 font-mono`}
        />
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label={shown ? 'Ẩn khoá' : 'Hiện khoá'} className={`min-h-[44px] w-16 shrink-0 rounded-xl border border-border bg-background text-xs text-fg/80 transition-colors hover:border-accent/50 ${FOCUS}`}>{shown ? 'Ẩn' : 'Hiện'}</button>
      </div>
      {error && <p role="alert" className={`mt-2 text-sm ${ERROR}`}>{error}</p>}
      {from && !error && <p className="mt-2 break-words text-xs text-fg/70">Đã đọc từ link: <span className="text-fg">{from}</span>. Các tuỳ chọn bên dưới lấy theo link.</p>}

      <div className="mt-4 flex min-h-[104px] items-center gap-4 rounded-xl border border-border bg-background p-4">
        <div className="relative h-14 w-14 shrink-0" aria-hidden>
          <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
            <circle cx="28" cy="28" r="24" fill="none" strokeWidth="4" className="stroke-border" />
            {left !== null && (
              <circle
                cx="28" cy="28" r="24" fill="none" strokeWidth="4" strokeLinecap="round"
                strokeDasharray={RING}
                strokeDashoffset={RING * (1 - left / period)}
                className={`motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-linear ${left <= 5 ? 'stroke-amber-500' : 'stroke-accent'}`}
              />
            )}
          </svg>
          <span className={`absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold tabular-nums ${left !== null && left <= 5 ? WARN : 'text-fg'}`}>{left ?? '–'}</span>
        </div>
        <div className="min-w-0 flex-1">
          <output aria-label="Mã hiện tại" className={`block whitespace-nowrap font-mono text-3xl font-semibold tabular-nums tracking-wide sm:text-4xl ${current ? 'text-fg' : 'text-fg/30'}`}>{current ? groupCode(current) : blank}</output>
          <p className="mt-1 text-xs text-fg/60">{left !== null ? <>Đổi sau <span className="font-mono tabular-nums text-fg/80">{left}</span> giây</> : 'Nhập khoá để xem mã'}</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-fg/60">
        <div className="rounded-lg border border-border px-3 py-2"><dt>Mã trước</dt><dd className="mt-0.5 font-mono text-sm tabular-nums text-fg/80">{exact ? groupCode(exact.previous) : blank}</dd></div>
        <div className="rounded-lg border border-border px-3 py-2"><dt>Mã kế tiếp</dt><dd className="mt-0.5 font-mono text-sm tabular-nums text-fg/80">{exact ? groupCode(exact.next) : blank}</dd></div>
      </dl>

      <button type="button" onClick={() => current && void copy(current)} disabled={!current} className={`${PRIMARY} mt-3 w-full`}>{copied ? 'Đã copy' : 'Copy mã'}</button>

      <div className="mt-4 space-y-3">
        <div>
          <p className="mb-2 text-xs text-fg/70">Thuật toán</p>
          <div className="flex flex-wrap gap-2">{ALGORITHMS.map((a) => <Chip key={a} on={algorithm === a} onClick={() => setOptions({ ...options, algorithm: a })}>{a}</Chip>)}</div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <div>
            <p className="mb-2 text-xs text-fg/70">Số chữ số</p>
            <div className="flex gap-2">{DIGITS.map((d) => <Chip key={d} on={digits === d} onClick={() => setOptions({ ...options, digits: d })}>{d} số</Chip>)}</div>
          </div>
          <div>
            <p className="mb-2 text-xs text-fg/70">Chu kỳ</p>
            <div className="flex gap-2">{PERIODS.map((p) => <Chip key={p} on={period === p} onClick={() => setOptions({ ...options, period: p })}>{p} giây</Chip>)}</div>
          </div>
        </div>
      </div>

      {link && (
        <div className="mt-4 rounded-xl border border-border bg-background p-4">
          <p className="text-sm font-medium text-fg">Khoá test mới</p>
          <p className="mt-1 text-xs text-fg/60">Quét bằng ứng dụng xác thực trên điện thoại để hai bên ra cùng một mã. Một số ứng dụng chỉ nhận SHA-1, 6 số, 30 giây.</p>
          <div className="mt-3 flex justify-center">
            <div className="rounded-xl bg-white p-2">
              <QRCodeCanvas value={link} size={528} marginSize={2} level="M" bgColor="#FFFFFF" fgColor="#08080E" style={{ width: 176, height: 176 }} role="img" aria-label="Mã QR của khoá test" />
            </div>
          </div>
          <div className="mt-3 divide-y divide-border border-t border-border">
            <CopyBlock label="Khoá" value={secret.replace(/(.{4})(?=.)/g, '$1 ')} copyText={secret} />
            <CopyBlock label="Link otpauth" value={link} copyText={link} />
          </div>
        </div>
      )}

      <p className="mt-4 text-xs text-fg/60">
        Giờ máy đang dùng: <span className="font-mono tabular-nums text-fg/80">{now !== null && key ? clockText(now) : '––:––:––'}</span>
        {now !== null && key && <> · Unix <span className="font-mono tabular-nums text-fg/80">{Math.floor(now / 1000)}</span></>}
        . Mã bị từ chối? Có thể lệch giờ máy: mã tính theo đồng hồ thiết bị, hãy bật tự đặt giờ rồi thử lại, hoặc thử mã trước / mã kế tiếp.
      </p>
      <p className="mt-2 text-xs text-fg/60">Khoá chỉ nằm trong bộ nhớ của trang này: không lưu vào máy, không gửi đi, tải lại trang là mất.</p>
    </Panel>
  )
}
