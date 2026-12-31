'use client'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { PasswordChecker } from '@/components/password/checker'
import { TotpBench } from '@/components/password/totp'
import { Chip, PRIMARY, SECONDARY, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import {
  DEFAULT_PASSWORD, DEFAULT_PHRASE, MAX_LENGTH, MIN_LENGTH, SEPARATORS,
  makePassword, makePhrase, makePin, makeUuid, passwordBits, phraseBits, strength,
  type PasswordOptions, type PhraseOptions,
} from '@/lib/password'

const TABS = [['password', 'Mật khẩu'], ['phrase', 'Cụm từ'], ['pin', 'PIN'], ['uuid', 'UUID']] as const
type Tab = (typeof TABS)[number][0]
const KEY = 'wv-password-options'
const SEPARATOR_NAME: Record<string, string> = { '-': 'Gạch ngang', '.': 'Dấu chấm', _: 'Gạch dưới', ' ': 'Dấu cách' }

interface Options { password: PasswordOptions; phrase: PhraseOptions; pin: number; uuid: { version: 4 | 7; count: number } }
const DEFAULTS: Options = { password: DEFAULT_PASSWORD, phrase: DEFAULT_PHRASE, pin: 6, uuid: { version: 4, count: 1 } }

const clamp = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback)

/** Saved options come from storage, so every number is checked before it is used as a length. */
function readOptions(): Options {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { password?: Partial<PasswordOptions>; phrase?: Partial<PhraseOptions>; pin?: unknown; uuid?: { version?: unknown; count?: unknown } }
    const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
    const p = s.password ?? {}
    const f = s.phrase ?? {}
    return {
      password: { length: clamp(p.length, MIN_LENGTH, MAX_LENGTH, 16), upper: flag(p.upper, true), digits: flag(p.digits, true), symbols: flag(p.symbols, true), clear: flag(p.clear, true) },
      phrase: { words: clamp(f.words, 4, 10, 6), capital: flag(f.capital, true), number: flag(f.number, true), separator: SEPARATORS.find((x) => x === f.separator) ?? '-' },
      pin: clamp(s.pin, 4, 12, 6),
      uuid: { version: s.uuid?.version === 7 ? 7 : 4, count: clamp(s.uuid?.count, 1, 100, 1) },
    }
  } catch {
    return DEFAULTS
  }
}

function make(tab: Tab, o: Options): string {
  if (tab === 'password') return makePassword(o.password)
  if (tab === 'phrase') return makePhrase(o.phrase)
  if (tab === 'pin') return makePin(o.pin)
  return Array.from({ length: o.uuid.count }, () => makeUuid(o.uuid.version)).join('\n')
}

function Slider({ label, unit, value, min, max, onChange }: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm text-fg/80">{label}<span className="text-xs text-fg/70"><span className="font-mono text-base font-semibold text-fg">{value}</span> {unit}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="mt-1 h-9 w-full cursor-pointer accent-accent [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]" />
    </label>
  )
}

const Chips = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>

export default function PasswordPage() {
  const [tab, setTab] = useState<Tab>('password')
  const [options, setOptions] = useState<Options | null>(null)
  const [round, setRound] = useState(0)
  const [copiedValue, setCopiedValue] = useState('')
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => setOptions(readOptions()), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new round means new random values
  const value = useMemo(() => (options ? make(tab, options) : ''), [tab, options, round])

  function change(next: Options) {
    setOptions(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage full */ }
  }

  const o = options ?? DEFAULTS
  const setPassword = (p: Partial<PasswordOptions>) => change({ ...o, password: { ...o.password, ...p } })
  const setPhrase = (p: Partial<PhraseOptions>) => change({ ...o, phrase: { ...o.phrase, ...p } })
  const bits = tab === 'password' ? passwordBits(o.password) : tab === 'phrase' ? phraseBits(o.phrase) : null
  const power = bits === null ? null : strength(bits)

  return (
    <ToolShell name="Mật Khẩu" icon="🔑" description="Tạo mật khẩu mạnh, cụm từ dễ nhớ, PIN, UUID, mã 2FA">
      <div className="mx-auto max-w-xl space-y-4">
        <Switch label="Loại" value={tab} options={TABS} onChange={setTab} />

        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <output className={`flex min-h-[88px] items-center justify-center whitespace-pre-wrap text-center font-mono leading-relaxed text-fg ${tab === 'uuid' ? 'max-h-72 overflow-y-auto break-all text-[11px] min-[380px]:text-xs sm:text-sm' : tab === 'pin' ? `${o.pin > 8 ? 'text-2xl' : 'text-4xl'} tracking-[0.15em]` : tab === 'phrase' ? 'break-words text-xl' : 'break-all text-xl sm:text-2xl'}`}>
            <span className={tab === 'uuid' ? 'm-auto' : ''}>
              {tab === 'password' ? Array.from(value).map((c, i) => <span key={i} className={/\d/.test(c) ? 'text-accent-soft' : /[a-z]/i.test(c) ? '' : 'text-fg/60'}>{c}</span>) : value}
            </span>
          </output>
          {power && (
            <div className="mt-3">
              <div className="grid grid-cols-4 gap-1" aria-hidden>
                {[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= power.level ? (power.level === 1 ? 'bg-red-500' : power.level === 2 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-border'}`} />)}
              </div>
              <p className="mt-1.5 text-center text-xs text-fg/70">{power.label}</p>
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRound(round + 1)} className={SECONDARY}>Tạo lại</button>
            <button type="button" onClick={() => { setCopiedValue(value); void copy(value) }} disabled={!value} className={PRIMARY}>{copied && copiedValue === value ? 'Đã copy' : 'Copy'}</button>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          {tab === 'password' && (
            <>
              <Slider label="Độ dài" unit="ký tự" value={o.password.length} min={MIN_LENGTH} max={MAX_LENGTH} onChange={(length) => setPassword({ length })} />
              <Chips>
                <Chip on={o.password.upper} onClick={() => setPassword({ upper: !o.password.upper })}>Chữ hoa</Chip>
                <Chip on={o.password.digits} onClick={() => setPassword({ digits: !o.password.digits })}>Số</Chip>
                <Chip on={o.password.symbols} onClick={() => setPassword({ symbols: !o.password.symbols })}>Ký hiệu</Chip>
                <Chip on={o.password.clear} onClick={() => setPassword({ clear: !o.password.clear })}>Bỏ ký tự dễ nhầm như l, 1, O, 0</Chip>
              </Chips>
            </>
          )}
          {tab === 'phrase' && (
            <>
              <Slider label="Số từ" unit="từ" value={o.phrase.words} min={4} max={10} onChange={(words) => setPhrase({ words })} />
              <Chips>
                <Chip on={o.phrase.capital} onClick={() => setPhrase({ capital: !o.phrase.capital })}>Viết hoa đầu từ</Chip>
                <Chip on={o.phrase.number} onClick={() => setPhrase({ number: !o.phrase.number })}>Thêm một số</Chip>
              </Chips>
              <div>
                <p className="mb-2 text-xs text-fg/70">Nối các từ bằng</p>
                <Chips>{SEPARATORS.map((s) => <Chip key={s} on={o.phrase.separator === s} onClick={() => setPhrase({ separator: s })}>{SEPARATOR_NAME[s]}</Chip>)}</Chips>
              </div>
            </>
          )}
          {tab === 'pin' && <Slider label="Độ dài" unit="số" value={o.pin} min={4} max={12} onChange={(pin) => change({ ...o, pin })} />}
          {tab === 'uuid' && (
            <>
              <Slider label="Số lượng" unit="mã" value={o.uuid.count} min={1} max={100} onChange={(count) => change({ ...o, uuid: { ...o.uuid, count } })} />
              <Chips>
                <Chip on={o.uuid.version === 4} onClick={() => change({ ...o, uuid: { ...o.uuid, version: 4 } })}>v4, ngẫu nhiên</Chip>
                <Chip on={o.uuid.version === 7} onClick={() => change({ ...o, uuid: { ...o.uuid, version: 7 } })}>v7, xếp theo thời gian</Chip>
              </Chips>
            </>
          )}
        </section>

        <p className="text-center text-xs text-fg/60">Tạo ngay trên máy bạn, không gửi đi và không lưu lại.</p>

        <PasswordChecker />

        <TotpBench />
      </div>
    </ToolShell>
  )
}
