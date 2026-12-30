'use client'
import { useEffect, useMemo, useState } from 'react'
import { QUIET } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { readJwt, relative, type Jwt, type JwtStatus } from '@/lib/jwt'

const BANNER: Record<JwtStatus, string> = {
  valid: 'border-green-500/40 bg-green-500/10 text-green-400 [[data-theme=light]_&]:text-green-700',
  expired: 'border-red-500/40 bg-red-500/10 text-red-400 [[data-theme=light]_&]:text-red-700',
  'not-yet': 'border-amber-500/40 bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700',
  'no-expiry': 'border-border bg-surface text-fg/80',
}
const MARK: Record<JwtStatus, string> = { valid: '✓', expired: '✕', 'not-yet': '◷', 'no-expiry': '∞' }

const when = (at: number) => new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

function Block({ title, text }: { title: string; text: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-1 flex min-h-[40px] items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-fg">{title}</h2>
        <button type="button" onClick={() => copy(text)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
      </div>
      <pre className="max-h-[60vh] overflow-auto rounded-xl border border-border bg-background p-3.5 font-mono text-sm leading-relaxed text-fg" data-testid={`jwt-${title.toLowerCase()}`}>{text}</pre>
    </section>
  )
}

/** Decodes a token as it is typed. Nothing is sent anywhere and the signature is not checked. */
export function JwtTab({ input, onChange }: { input: string; onChange: (s: string) => void }) {
  // The clock moves, so "còn 12 phút" has to as well.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(tick)
  }, [])

  const { jwt, error } = useMemo<{ jwt: Jwt | null; error: string }>(() => {
    if (!input.trim()) return { jwt: null, error: '' }
    try { return { jwt: readJwt(input, now), error: '' } } catch (e) { return { jwt: null, error: e instanceof Error ? e.message : 'Không đọc được token này.' } }
  }, [input, now])

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
          <label htmlFor="jwt-input" className="font-display text-base font-semibold text-fg">Token</label>
          <button type="button" onClick={() => onChange('')} disabled={!input} className={`-mr-2 ${QUIET} disabled:opacity-40`}>Xoá</button>
        </div>
        <textarea id="jwt-input" value={input} onChange={(e) => onChange(e.target.value)} rows={5} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          placeholder="Dán JWT vào đây: eyJhbGciOi… (có chữ Bearer ở đầu cũng được)"
          className="block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-xs leading-6 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent" />
        <p className="mt-2 text-xs text-fg/60">Token được đọc ngay trên máy bạn, không gửi đi đâu.</p>
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}

      {jwt && (
        <>
          <div className={`rounded-2xl border p-4 sm:p-5 ${BANNER[jwt.status]}`} role="status" data-testid="jwt-status">
            <p className="flex items-center gap-2.5 font-display text-lg font-semibold"><span aria-hidden className="font-mono">{MARK[jwt.status]}</span>{jwt.summary}</p>
            {jwt.times.length > 0 && (
              <dl className="mt-3 space-y-2 border-t border-current/20 pt-3 text-sm">
                {jwt.times.map((t) => (
                  <div key={t.claim} className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <dt className="text-fg/70">{t.label} <span className="font-mono text-xs text-fg/60">{t.claim}</span></dt>
                    <dd className="font-mono text-fg">{when(t.at)} <span className="text-xs text-fg/60">· {relative(t.at, now)}</span></dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-400 [[data-theme=light]_&]:text-amber-700" data-testid="jwt-note">
            {jwt.unsigned
              ? 'Token này không có chữ ký (alg: none): ai cũng tự viết ra được. Đừng tin nội dung của nó.'
              : `Chữ ký ${jwt.alg ? `(${jwt.alg}) ` : ''}không được kiểm tra ở đây. Trang này chỉ đọc nội dung; token có thật hay bị sửa thì chỉ server giữ khoá mới biết.`}
          </p>

          <Block title="Payload" text={jwt.payload} />
          <Block title="Header" text={jwt.header} />
        </>
      )}
    </div>
  )
}
