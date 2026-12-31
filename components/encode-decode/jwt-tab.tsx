'use client'
import { useEffect, useMemo, useState } from 'react'
import { Chip, FIELD, FOCUS, Field, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { readKey } from '@/lib/hash'
import { HS_ALGORITHMS, algKind, readJwt, readObject, relative, samplePayload, signJwt, verifyJwt, withExpiry, type HsAlgorithm, type Jwt, type JwtStatus } from '@/lib/jwt'

const BANNER: Record<JwtStatus, string> = {
  valid: 'border-green-500/40 bg-green-500/10 text-green-400 [[data-theme=light]_&]:text-green-700',
  expired: 'border-red-500/40 bg-red-500/10 text-red-400 [[data-theme=light]_&]:text-red-700',
  'not-yet': 'border-amber-500/40 bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700',
  'no-expiry': 'border-border bg-surface text-fg/80',
}
const MARK: Record<JwtStatus, string> = { valid: '✓', expired: '✕', 'not-yet': '◷', 'no-expiry': '∞' }

const OK = 'text-green-400 [[data-theme=light]_&]:text-green-700'
const BAD = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const WARN_BOX = 'rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-400 [[data-theme=light]_&]:text-amber-700'
const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-[13px] leading-6 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'

const SECRET_FORMATS = [['text', 'Chữ'], ['base64', 'Base64']] as const
type SecretFormat = (typeof SECRET_FORMATS)[number][0]
const ALG_OPTIONS = HS_ALGORITHMS.map((a) => [a, a] as const)
const EXPIRY = [[300, '5 phút'], [3600, '1 giờ'], [86_400, '1 ngày']] as const
const SAMPLE_HEADER = '{\n  "alg": "HS256",\n  "typ": "JWT"\n}'

/** The shared secret. It lives in this component's state only: never saved, never put in a link, never sent. */
interface Secret { text: string; format: SecretFormat; shown: boolean }

function SecretField({ label, secret, onChange }: { label: string; secret: Secret; onChange: (s: Secret) => void }) {
  const bad = secret.text !== '' && readKey(secret.text, secret.format) === null
  return (
    <div className="space-y-2.5">
      <Field label="Khoá bí mật" hint={bad ? <span role="alert" className={BAD}>Khoá này không phải Base64 hợp lệ</span> : 'Khoá chỉ nằm trong trang này: không lưu, không gửi đi đâu, tải lại là mất.'}>
        <span className="flex gap-2">
          <input
            type={secret.shown ? 'text' : 'password'}
            value={secret.text}
            onChange={(e) => onChange({ ...secret, text: e.target.value })}
            aria-label={label}
            aria-invalid={bad}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${FIELD} min-w-0 flex-1 font-mono`}
          />
          <button type="button" onClick={() => onChange({ ...secret, shown: !secret.shown })} aria-pressed={secret.shown} className={`min-h-[44px] w-16 shrink-0 rounded-xl border border-border bg-background text-xs text-fg/80 transition-colors hover:border-accent/50 ${FOCUS}`}>{secret.shown ? 'Ẩn' : 'Hiện'}</button>
        </span>
      </Field>
      <div role="group" aria-label="Khoá được viết dạng" className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-fg/70">Khoá viết dạng</span>
        {SECRET_FORMATS.map(([id, text]) => <Chip key={id} on={secret.format === id} onClick={() => onChange({ ...secret, format: id })}>{text}</Chip>)}
      </div>
    </div>
  )
}

const secretBytes = (secret: Secret): Uint8Array | null => {
  const bytes = secret.text === '' ? null : readKey(secret.text, secret.format)
  return bytes && bytes.length > 0 ? bytes : null
}

/** Checks an HS256 / HS384 / HS512 signature against a secret; says plainly what it cannot check. */
function VerifyPanel({ token, jwt, secret, onSecret }: { token: string; jwt: Jwt; secret: Secret; onSecret: (s: Secret) => void }) {
  const kind = jwt.unsigned ? 'none' : algKind(jwt.alg)
  const [verdict, setVerdict] = useState<'ok' | 'bad' | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let stale = false
    setVerdict(null)
    setProblem('')
    const bytes = kind === 'hmac' ? secretBytes(secret) : null
    if (!bytes) return
    verifyJwt(token, bytes)
      .then((ok) => { if (!stale) setVerdict(ok ? 'ok' : 'bad') })
      .catch((e: unknown) => { if (!stale) setProblem(e instanceof Error ? e.message : 'Không kiểm tra được chữ ký.') })
    return () => { stale = true }
  }, [token, kind, secret])

  if (kind === 'none') {
    return <p className={WARN_BOX} data-testid="jwt-note">⚠ Token này không có chữ ký ({jwt.alg.toLowerCase() === 'none' ? 'alg: none' : 'phần chữ ký để trống'}): ai cũng tự viết ra được. Đừng tin nội dung của nó, và server nào nhận token kiểu này là có lỗ hổng.</p>
  }
  if (kind !== 'hmac') {
    return (
      <p className={WARN_BOX} data-testid="jwt-note">
        {kind === 'public-key'
          ? <>Token này ký bằng <span className="font-mono">{jwt.alg}</span>, loại dùng cặp khoá riêng và khoá công khai. Kiểm tra chữ ký loại này cần public key và chưa được hỗ trợ ở đây; trang chỉ đọc nội dung.</>
          : <>Chữ ký {jwt.alg ? <>(<span className="font-mono">{jwt.alg}</span>) </> : ''}không kiểm tra được ở đây: chỉ hỗ trợ HS256, HS384 và HS512. Trang chỉ đọc nội dung.</>}
      </p>
    )
  }
  return (
    <Panel title="Kiểm tra chữ ký" aside={<span className="font-mono text-xs text-fg/60">{jwt.alg}</span>}>
      <SecretField label="Khoá bí mật để kiểm tra" secret={secret} onChange={onSecret} />
      {problem && <p role="alert" className={`mt-3 text-sm ${BAD}`}>{problem}</p>}
      {verdict && (
        <p role="status" data-testid="jwt-verdict" className={`mt-3 font-display text-lg font-semibold ${verdict === 'ok' ? OK : BAD}`}>
          {verdict === 'ok' ? '✓ Chữ ký đúng' : '✕ Chữ ký sai'}
        </p>
      )}
      {!verdict && !problem && <p className="mt-3 text-sm text-fg/70" data-testid="jwt-unchecked">Chữ ký chưa được kiểm tra. Nhập khoá bí mật để biết token có bị sửa hay không.</p>}
      {verdict === 'bad' && <p className="mt-1 text-xs leading-relaxed text-fg/70">Hoặc khoá không phải khoá đã ký, hoặc token đã bị sửa sau khi ký. Thử đổi dạng khoá (Chữ / Base64) nếu khoá của bạn là chuỗi Base64.</p>}
      <p className="mt-3 text-xs leading-relaxed text-fg/60" data-testid="jwt-note">
        Chữ ký đúng chỉ nói rằng token không bị sửa và được ký bằng khoá này. Nó không có nghĩa token còn dùng được: hạn của token xem ở dòng trạng thái phía trên.
      </p>
    </Panel>
  )
}

/** Builds a signed token for testing an API or a client. */
function MakePanel({ jwt, secret, onSecret, onUse }: { jwt: Jwt | null; secret: Secret; onSecret: (s: Secret) => void; onUse: (token: string) => void }) {
  const [open, setOpen] = useState(false)
  const [header, setHeader] = useState(SAMPLE_HEADER)
  const [payload, setPayload] = useState('')
  const [alg, setAlg] = useState<HsAlgorithm>('HS256')
  const [token, setToken] = useState('')
  const [problem, setProblem] = useState('')
  const { copied, copy } = useCopyToClipboard()

  const start = () => {
    if (!payload) setPayload(samplePayload(Date.now()))
    setOpen(true)
  }
  const fromToken = () => {
    if (!jwt) return
    setHeader(jwt.header)
    setPayload(jwt.payload)
    if (algKind(jwt.alg) === 'hmac') setAlg(jwt.alg as HsAlgorithm)
  }
  // The header text follows the switch, so what is shown is what gets signed.
  const pickAlg = (next: HsAlgorithm) => {
    setAlg(next)
    try { setHeader(JSON.stringify({ ...readObject(header, 'Header'), alg: next }, null, 2)) } catch { /* left as typed; the error is shown below */ }
  }
  const expireIn = (seconds: number) => {
    try { setPayload(withExpiry(payload, seconds, Date.now())); setProblem('') } catch (e) { setProblem(e instanceof Error ? e.message : 'Payload chưa hợp lệ.') }
  }

  useEffect(() => {
    let stale = false
    if (!open) return
    const bytes = secretBytes(secret)
    let parts: [Record<string, unknown>, Record<string, unknown>]
    try { parts = [readObject(header, 'Header'), readObject(payload, 'Payload')] } catch (e) {
      setToken('')
      setProblem(e instanceof Error ? e.message : 'JSON chưa hợp lệ.')
      return
    }
    setProblem('')
    if (!bytes) { setToken(''); return }
    signJwt(parts[0], parts[1], bytes, alg)
      .then((t) => { if (!stale) setToken(t) })
      .catch((e: unknown) => { if (!stale) { setToken(''); setProblem(e instanceof Error ? e.message : 'Không ký được token.') } })
    return () => { stale = true }
  }, [open, header, payload, alg, secret])

  if (!open) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-display text-base font-semibold text-fg">Tạo JWT để test</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-fg/60">Tự viết header, payload rồi ký bằng HS256, HS384 hoặc HS512 để thử API của bạn.</p>
        </div>
        <button type="button" onClick={start} className={SECONDARY}>Mở ra</button>
      </section>
    )
  }
  return (
    <Panel title="Tạo JWT để test" aside={<button type="button" onClick={() => setOpen(false)} className={`-mr-2 ${QUIET}`}>Thu gọn</button>}>
      <div className="space-y-4">
        <p className={WARN_BOX}>Chỉ dùng để test. Đừng dán khoá thật của hệ thống đang chạy vào một trang web, kể cả trang này.</p>
        {jwt && <button type="button" onClick={fromToken} className={`${SECONDARY} min-h-[40px]`}>Lấy header và payload từ token đang đọc</button>}

        <Switch label="Thuật toán ký" value={alg} options={ALG_OPTIONS} onChange={pickAlg} />

        <label className="block">
          <span className="mb-1.5 block text-xs text-fg/70">Header <span className="text-fg/50">(alg luôn được đặt theo thuật toán chọn ở trên)</span></span>
          <textarea value={header} onChange={(e) => setHeader(e.target.value)} rows={4} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Header của token mới" className={AREA} />
        </label>

        <div>
          <label className="block">
            <span className="mb-1.5 block text-xs text-fg/70">Payload</span>
            <textarea value={payload} onChange={(e) => setPayload(e.target.value)} rows={9} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Payload của token mới" className={AREA} />
          </label>
          <div role="group" aria-label="Đặt hạn cho token" className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-fg/70">Hết hạn sau</span>
            {EXPIRY.map(([seconds, text]) => (
              <button key={seconds} type="button" onClick={() => expireIn(seconds)} className={`min-h-[40px] rounded-full border border-border bg-background px-4 text-sm text-fg/80 transition-colors hover:border-accent/50 hover:text-fg ${FOCUS}`}>{text}</button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-fg/60">Bấm để đặt <span className="font-mono">iat</span> là lúc này và <span className="font-mono">exp</span> theo khoảng đã chọn.</p>
        </div>

        <SecretField label="Khoá bí mật để ký" secret={secret} onChange={onSecret} />

        {problem && <p role="alert" className={`text-sm ${BAD}`}>{problem}</p>}

        <div>
          <div className="mb-1 flex min-h-[40px] items-center justify-between gap-3">
            <h3 className="text-xs font-medium text-fg/80">Token đã ký <span className="font-mono text-fg/60">{alg}</span></h3>
            <span className="-mr-2 flex">
              <button type="button" onClick={() => onUse(token)} disabled={!token} className={`${QUIET} disabled:opacity-40`}>Đọc thử</button>
              <button type="button" onClick={() => copy(token)} disabled={!token} className={`${QUIET} disabled:opacity-40`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
            </span>
          </div>
          <pre data-testid="jwt-made" className={`max-h-[40vh] overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-background p-3.5 font-mono text-xs leading-6 ${token ? 'text-fg' : 'text-fg/45'}`}>{token || (problem ? 'Sửa lỗi ở trên để có token.' : 'Nhập khoá bí mật để ký.')}</pre>
        </div>
      </div>
    </Panel>
  )
}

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

/** Decodes a token as it is typed, checks an HMAC signature against a secret, and makes test tokens. Nothing is sent anywhere. */
export function JwtTab({ input, onChange }: { input: string; onChange: (s: string) => void }) {
  // The clock moves, so "còn 12 phút" has to as well.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(tick)
  }, [])

  // One secret for checking and for making: a token made below verifies above without retyping it.
  const [secret, setSecret] = useState<Secret>({ text: '', format: 'text', shown: false })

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

          <VerifyPanel token={input} jwt={jwt} secret={secret} onSecret={setSecret} />

          <Block title="Payload" text={jwt.payload} />
          <Block title="Header" text={jwt.header} />
        </>
      )}

      <MakePanel jwt={jwt} secret={secret} onSecret={setSecret} onUse={onChange} />
    </div>
  )
}
