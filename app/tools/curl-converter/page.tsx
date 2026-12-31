'use client'
import { useMemo, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Chip, FOCUS, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { bodyView, cookiesOf, hasSecrets, maskRequest, parseCurl, queryOf, type CurlRequest, type Pair } from '@/lib/curl'
import { CODE_LANGS, LANG_TITLES, generateCode, toCurl, type CodeLang } from '@/lib/curl-code'

const SAMPLE = `curl 'https://api.example.com/v1/payments?expand=customer' \\
  -X POST \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer demo-token-51Nv8xKq2mPz7RtYcW9aBdEf' \\
  -H 'Idempotency-Key: 7f3c2a10-88d1-4c1e-9a55-2f0b6c1d9e42' \\
  --data-raw '{"amount":150000,"currency":"VND","description":"Thanh toán đơn hàng #1024"}' \\
  --compressed`

const VIEWS = [['read', 'Đọc lệnh'], ['code', 'Code']] as const
type View = (typeof VIEWS)[number][0]

const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-[13px] leading-relaxed text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const PRE = 'overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-fg [tab-size:2]'
const NOTE = 'rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-400 [[data-theme=light]_&]:text-amber-700'
const METHOD_TONE: Record<string, string> = {
  GET: 'border-green-500/40 bg-green-500/10 text-green-400 [[data-theme=light]_&]:text-green-700',
  DELETE: 'border-red-500/40 bg-red-500/10 text-red-400 [[data-theme=light]_&]:text-red-700',
}

function Table({ title, rows, testId }: { title: string; rows: Pair[]; testId: string }) {
  if (rows.length === 0) return null
  return (
    <div data-testid={testId}>
      <h3 className="mb-1.5 text-xs text-fg/70">{title} <span className="font-mono text-fg/50">{rows.length}</span></h3>
      <dl className="divide-y divide-border rounded-xl border border-border bg-background">
        {rows.map(([name, value], i) => (
          <div key={i} className="px-3 py-2 sm:flex sm:gap-3">
            <dt className="break-all font-mono text-xs font-semibold text-accent-soft sm:w-44 sm:shrink-0">{name}</dt>
            <dd className="min-w-0 flex-1 break-all font-mono text-xs leading-relaxed text-fg">{value === '' ? <span className="font-sans text-fg/50">(rỗng)</span> : value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function ReadView({ request }: { request: CurlRequest }) {
  const query = queryOf(request.url)
  const cookies = cookiesOf(request)
  const body = bodyView(request)
  const headers = request.headers.filter(([n]) => n.toLowerCase() !== 'cookie')
  const flags = [request.location && '-L đi theo chuyển hướng', request.insecure && '-k bỏ kiểm tra chứng chỉ', request.compressed && '--compressed nhận phản hồi nén'].filter((f): f is string => typeof f === 'string')
  return (
    <Panel title="Lệnh này gửi gì">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5">
          <span className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${METHOD_TONE[request.method] ?? 'border-accent/50 bg-accent/15 text-accent-soft'}`} data-testid="curl-method">{request.method}</span>
          <span className="min-w-0 break-all pt-0.5 font-mono text-sm leading-relaxed text-fg" data-testid="curl-url">{request.url}</span>
        </div>
        <Table title="Tham số trên URL" rows={query} testId="curl-query" />
        <Table title="Header" rows={headers} testId="curl-headers" />
        <Table title="Cookie" rows={cookies} testId="curl-cookies" />
        {request.auth && <Table title="Đăng nhập Basic (-u)" rows={[['Tên', request.auth.user], ['Mật khẩu', request.auth.password]]} testId="curl-auth" />}
        {body.kind === 'json' && (
          <div>
            <h3 className="mb-1.5 text-xs text-fg/70">Body — JSON</h3>
            <pre className={PRE} data-testid="curl-body">{body.pretty}</pre>
          </div>
        )}
        {body.kind === 'pairs' && <Table title="Body — form urlencoded" rows={body.pairs} testId="curl-body" />}
        {body.kind === 'form' && <Table title="Body — multipart (-F)" rows={body.fields.map((f): Pair => [f.name, f.file ? `📎 file: ${f.value}` : f.value])} testId="curl-body" />}
        {body.kind === 'text' && (
          <div>
            <h3 className="mb-1.5 text-xs text-fg/70">Body</h3>
            <pre className={`${PRE} whitespace-pre-wrap break-all`} data-testid="curl-body">{body.text}</pre>
          </div>
        )}
        {flags.length > 0 && (
          <ul className="flex flex-wrap gap-2" data-testid="curl-flags">
            {flags.map((f) => <li key={f} className="rounded-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-fg/80">{f}</li>)}
          </ul>
        )}
        {request.warnings.length > 0 && (
          <ul className={`space-y-2 ${NOTE}`} data-testid="curl-warnings">
            {request.warnings.map((w) => <li key={w} className="break-words">{w}</li>)}
          </ul>
        )}
        {request.ignored.length > 0 && (
          <p className="text-xs leading-relaxed text-fg/60" data-testid="curl-ignored">
            Bỏ qua (không đổi nội dung gửi đi, hoặc chưa hỗ trợ): <span className="break-all font-mono text-fg/80">{request.ignored.join(' · ')}</span>
          </p>
        )}
      </div>
    </Panel>
  )
}

function CodeView({ request, masked }: { request: CurlRequest; masked: boolean }) {
  const [lang, setLang] = useState<CodeLang>('fetch')
  const [oneLine, setOneLine] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const out = useMemo(() => (lang === 'curl' ? { code: toCurl(request, oneLine), notes: [] } : generateCode(lang, request)), [lang, request, oneLine])
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Ngôn ngữ">
        {CODE_LANGS.map(([id, label]) => <Chip key={id} on={lang === id} onClick={() => setLang(id)}>{label}</Chip>)}
      </div>
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-1 flex min-h-[40px] items-center justify-between gap-3">
          <h2 className="min-w-0 font-display text-base font-semibold text-fg">{LANG_TITLES[lang]}</h2>
          <button type="button" onClick={() => copy(out.code)} className={`-mr-2 shrink-0 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy code'}</button>
        </div>
        {lang === 'curl' && (
          <div className="mb-3">
            <Switch label="Kiểu viết" value={oneLine ? 'one' : 'many'} options={[['many', 'Nhiều dòng'], ['one', 'Một dòng']] as const} onChange={(v) => setOneLine(v === 'one')} />
          </div>
        )}
        <pre className={`${PRE} ${lang === 'curl' && oneLine ? 'whitespace-pre-wrap break-all' : ''}`} data-testid="curl-code">{out.code}</pre>
        {masked && <p className={`mt-3 ${NOTE}`} data-testid="curl-masked-note">Đang che bí mật: code này dán vào ticket được, nhưng chạy sẽ sai token. Tắt “Che bí mật” để lấy bản chạy thật.</p>}
        {out.notes.length > 0 && (
          <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-fg/70" data-testid="curl-notes">
            {out.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
      </section>
    </div>
  )
}

const O = ({ children }: { children: string }) => <span className="font-mono text-accent-soft">{children}</span>

export default function CurlConverterPage() {
  const [text, setText] = useState('')
  const [view, setView] = useState<View>('read')
  /** null = follow what the command holds: on when a secret is found. */
  const [maskChoice, setMaskChoice] = useState<boolean | null>(null)

  const parsed = useMemo(() => parseCurl(text), [text])
  const request = parsed.ok ? parsed.request : null
  const secret = useMemo(() => (request ? hasSecrets(request) : false), [request])
  const mask = maskChoice ?? secret
  const shown = useMemo(() => (request && mask ? maskRequest(request) : request), [request, mask])

  return (
    <ToolShell name="cURL" icon="⇢" description="Đọc lệnh curl và đổi thành code">
      <div className="mx-auto max-w-2xl space-y-4 [font-variant-ligatures:none]">
        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="mb-2 flex min-h-[28px] items-center justify-between gap-3">
            <label htmlFor="curl-input" className="font-display text-base font-semibold text-fg">Lệnh curl</label>
            <span className="font-mono text-xs text-fg/60">{text.length.toLocaleString('vi-VN')} ký tự</span>
          </div>
          <textarea
            id="curl-input"
            value={text}
            onChange={(e) => { setText(e.target.value); setMaskChoice(null) }}
            rows={7}
            placeholder={"Dán lệnh curl vào đây — ví dụ “Copy as cURL” từ DevTools\ncurl https://api.example.com/users -H 'Accept: application/json'"}
            aria-invalid={text.trim() !== '' && !parsed.ok}
            aria-describedby={text.trim() !== '' && !parsed.ok ? 'curl-error' : undefined}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            className={AREA}
          />
          {text.trim() !== '' && !parsed.ok && <p id="curl-error" role="alert" className="mt-2 text-sm leading-relaxed text-red-400 [[data-theme=light]_&]:text-red-700">{parsed.error}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setText(SAMPLE); setMaskChoice(null) }} className={SECONDARY}>Dùng ví dụ</button>
            <button type="button" onClick={() => { setText(''); setMaskChoice(null) }} disabled={!text} className={SECONDARY}>Xoá</button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={mask}
            onClick={() => setMaskChoice(!mask)}
            className={`mt-3 flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors ${FOCUS} ${mask ? 'border-accent bg-accent/10' : 'border-border bg-background'}`}
          >
            <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${mask ? 'bg-accent' : 'bg-overlay/[0.15]'}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${mask ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-fg">Che bí mật</span>
              <span className="block text-xs leading-snug text-fg/60">
                {!secret ? 'Che Authorization, cookie, API key, mật khẩu — chỉ giữ vài ký tự đầu và cuối.'
                  : mask ? 'Thấy token, cookie hoặc mật khẩu trong lệnh: đã che để bạn dán vào ticket.'
                  : 'Đang hiện nguyên token, cookie, mật khẩu: cẩn thận khi chụp màn hình hoặc chia sẻ.'}
              </span>
            </span>
          </button>
          <p className="mt-3 text-xs leading-relaxed text-fg/60">Lệnh được đọc ngay trên máy bạn, không gửi đi đâu và không lưu lại — tải lại trang là mất.</p>
        </section>

        {shown && (
          <>
            <Switch label="Xem" value={view} options={VIEWS} onChange={setView} />
            {view === 'read' ? <ReadView request={shown} /> : <CodeView request={shown} masked={mask && secret} />}
          </>
        )}

        <details className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <summary className={`cursor-pointer rounded-lg font-display text-base font-semibold text-fg ${FOCUS}`}>Những gì đọc được</summary>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg/80">
            <li>Lệnh nhiều dòng nối bằng <O>\</O>, nháy đơn, nháy kép và kiểu <O>$&apos;…&apos;</O> mà Chrome, Firefox chép ra.</li>
            <li><O>-X</O> <O>-H</O> <O>-d</O> <O>--data</O> <O>--data-raw</O> <O>--data-binary</O> <O>--data-urlencode</O> <O>--json</O> <O>-F</O></li>
            <li><O>-u</O> <O>-b</O> <O>-A</O> <O>-e</O> <O>-I</O> <O>-G</O> <O>-k</O> <O>-L</O> <O>--compressed</O> <O>--url</O></li>
            <li>Có <O>-d</O> mà không ghi <O>-X</O> thì là POST; <O>-G</O> đưa dữ liệu lên URL; <O>-I</O> là HEAD.</li>
            <li>Tuỳ chọn khác được liệt kê ở mục “Bỏ qua”, không làm hỏng việc đọc. Biến shell như <O>$TOKEN</O> được giữ nguyên chữ, không ai chạy lệnh của bạn cả.</li>
          </ul>
        </details>
      </div>
    </ToolShell>
  )
}
