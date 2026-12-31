'use client'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chip, FIELD, FOCUS, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  DEFAULT_OPTIONS, ENCODINGS, ORDERS, PRESETS, buildRawString, findSignature, isPreset, parseParams, signatureFields, utf8Length,
  type InputKind, type SignEncoding, type SignOptions, type SignOrder, type SignParam, type SignRow,
} from '@/lib/sign-params'

const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const CELL = `min-h-[40px] w-full min-w-0 rounded-lg border border-border bg-background px-2.5 font-mono text-[13px] text-fg outline-none transition-colors placeholder:text-fg/40 focus:border-accent`
const WARN = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'
const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const OK = 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700'

/** A request made up for the example, signed with SAMPLE_KEY: sorted A→Z, key=value joined with &, HMAC-SHA256. */
export const SAMPLE_KEY = 'test-secret'
const SAMPLE = `{
  "requestId": "REQ-0001",
  "orderId": "DH-2026-001",
  "amount": 50000,
  "orderInfo": "Thanh toán đơn hàng Tết",
  "signature": "3eb80a6d1b7819bcd3143bc49116898fd81550c049c21d6da34676f5f0c7eea1"
}`

const KIND: Record<InputKind, string> = { empty: '', json: 'JSON', query: 'query string', lines: 'các dòng key=value' }
const ORDER_HINT: Record<SignOrder, string> = {
  given: 'Giữ đúng thứ tự trong dữ liệu đã dán.',
  sorted: 'Xếp key theo thứ tự byte: số, CHỮ HOA, dấu _, rồi chữ thường. Đây là kiểu sort mặc định của hầu hết ngôn ngữ.',
  custom: 'Gõ các key theo đúng thứ tự tài liệu yêu cầu, cách nhau bằng dấu phẩy. Key không gõ vào thì không được ký.',
}
const ENCODING_HINT: Record<SignEncoding, string> = {
  raw: 'Giá trị được ghép y như trong bảng.',
  url: 'Giá trị qua encodeURIComponent: dấu cách thành %20. Key giữ nguyên.',
  form: 'Kiểu form: dấu cách thành +, các dấu ! \' ( ) ~ cũng được mã hoá. Key giữ nguyên.',
}

/** A control with its name above and one line saying what it changes. */
function Option({ name, hint, children }: { name: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-fg/80">{name}</p>
      {children}
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-fg/60">{hint}</p>}
    </div>
  )
}

export interface SignOutput {
  /** The string to sign. */
  raw: string
  /** The signature the pasted data came with, if it had one. */
  signature: SignParam | null
}

/** Paste a request, see its parameters, and build the exact string that gets signed. Nothing here is saved or sent. */
export function SignParamsPanel({ onChange, onSample, verdict }: {
  onChange: (out: SignOutput) => void
  onSample: () => void
  /** The result of comparing, repeated next to the string so it is in view while the choices are being changed. */
  verdict: { ok: boolean; text: string } | null
}) {
  const [input, setInput] = useState('')
  const [kind, setKind] = useState<InputKind>('empty')
  const [parseError, setParseError] = useState('')
  const [rows, setRows] = useState<SignRow[]>([])
  const [options, setOptions] = useState<SignOptions>(DEFAULT_OPTIONS)
  const [adding, setAdding] = useState('')
  const { copied, copy } = useCopyToClipboard()

  const set = (patch: Partial<SignOptions>) => setOptions((o) => ({ ...o, ...patch }))

  // New data replaces the table and the list of signature fields; the other choices stay.
  const read = (text: string) => {
    setInput(text)
    const parsed = parseParams(text)
    setKind(parsed.kind)
    setParseError(parsed.error)
    setRows(parsed.params.map((p) => ({ ...p, on: true })))
    set({ exclude: signatureFields(parsed.params) })
  }

  const editRow = (index: number, patch: Partial<SignRow>) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)))

  const addExclude = () => {
    const key = adding.trim()
    if (key && !options.exclude.some((k) => k.toLowerCase() === key.toLowerCase())) set({ exclude: [...options.exclude, key] })
    setAdding('')
  }

  const built = useMemo(() => buildRawString(rows, options), [rows, options])
  const signature = useMemo(() => findSignature(rows), [rows])
  const signatureKey = signature?.key ?? null
  const signatureValue = signature?.value ?? null

  useEffect(() => {
    onChange({ raw: built.raw, signature: signatureKey !== null && signatureValue !== null ? { key: signatureKey, value: signatureValue } : null })
  }, [built.raw, signatureKey, signatureValue, onChange])

  const excluded = (key: string) => options.exclude.some((k) => k.trim().toLowerCase() === key.toLowerCase())

  return (
    <div className="space-y-4">
      <Panel
        title="Dữ liệu nhận được"
        aside={
          <span className="-mr-2 flex">
            <button type="button" onClick={() => { read(SAMPLE); onSample() }} className={QUIET}>Dùng ví dụ</button>
            <button type="button" onClick={() => read('')} disabled={!input} className={`${QUIET} disabled:opacity-40`}>Xoá</button>
          </span>
        }
      >
        <textarea
          value={input}
          onChange={(e) => read(e.target.value)}
          placeholder={'Dán JSON, query string hoặc URL, hay mỗi dòng một key=value\n{"orderId":"A1","amount":50000,"signature":"..."}'}
          aria-label="Dữ liệu cần ký"
          rows={5}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          className={AREA}
        />
        {input === SAMPLE && <p className="mt-2 text-xs leading-relaxed text-fg/70" data-testid="sign-sample-note">Ví dụ này được ký bằng khoá <span className="font-mono">{SAMPLE_KEY}</span>, đã điền sẵn vào ô khoá bên dưới.</p>}
        {parseError ? (
          <p role="alert" className={`mt-2 text-xs ${ERROR}`}>{parseError}</p>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-fg/60" data-testid="sign-kind">
            {kind === 'empty'
              ? 'Mọi thứ được tính ngay trên máy bạn, không lưu và không gửi đi đâu.'
              : <>Đọc được <span className="font-mono">{rows.length}</span> tham số từ {KIND[kind]}.{kind === 'json' ? ' Số giữ nguyên như đã viết, null thành rỗng, object và mảng lồng nhau được viết gọn bằng JSON.stringify.' : kind === 'query' ? ' Giá trị đã được giải mã (%20 và + thành dấu cách).' : ' Giá trị giữ nguyên từng ký tự.'}</>}
          </p>
        )}
      </Panel>

      {rows.length > 0 && (
        <Panel title="Tham số" aside={<span className="font-mono text-xs text-fg/60">{built.used.length}/{rows.length} được ký</span>}>
          <ul className="space-y-1.5" data-testid="sign-rows">
            {rows.map((row, i) => {
              const out = excluded(row.key)
              return (
                <li key={i} className={`grid grid-cols-[40px_minmax(0,2fr)_minmax(0,3fr)] items-center gap-1.5 ${row.on && !out ? '' : 'opacity-50'}`}>
                  <label className="flex h-10 w-10 cursor-pointer items-center justify-center">
                    <input type="checkbox" checked={row.on && !out} disabled={out} onChange={(e) => editRow(i, { on: e.target.checked })} aria-label={`Đưa ${row.key || 'tham số này'} vào chuỗi ký`} className="h-5 w-5 accent-accent" />
                  </label>
                  <input value={row.key} onChange={(e) => editRow(i, { key: e.target.value })} aria-label={`Key dòng ${i + 1}`} placeholder="key" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={CELL} />
                  <input value={row.value} onChange={(e) => editRow(i, { value: e.target.value })} aria-label={`Giá trị của ${row.key || `dòng ${i + 1}`}`} placeholder="(rỗng)" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={CELL} />
                </li>
              )
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" onClick={() => setRows((all) => [...all, { key: '', value: '', on: true }])} className={`${SECONDARY} min-h-[40px]`}>+ Thêm tham số</button>
            <p className="min-w-0 flex-1 text-xs text-fg/60">Sửa thẳng trong bảng để thử, bỏ tick để loại một tham số.</p>
          </div>
        </Panel>
      )}

      <Panel title="Cách ghép chuỗi ký">
        <div className="space-y-5">
          <div role="group" aria-label="Mẫu ghép sẵn" className="flex flex-wrap gap-2">
            {PRESETS.map((p) => <Chip key={p.id} on={isPreset(options, p.id)} onClick={() => set(p.set)}>{p.label}</Chip>)}
          </div>

          <Option name="Thứ tự tham số" hint={ORDER_HINT[options.order]}>
            <Switch label="Thứ tự tham số" value={options.order} options={ORDERS} onChange={(order) => set(order === 'custom' && !options.customOrder.trim() ? { order, customOrder: rows.filter((r) => r.on && r.key !== '' && !excluded(r.key)).map((r) => r.key).filter((k, i, all) => all.indexOf(k) === i).join(',') } : { order })} />
            {options.order === 'custom' && (
              <>
                <input value={options.customOrder} onChange={(e) => set({ customOrder: e.target.value })} placeholder="amount,orderId,requestId" aria-label="Thứ tự key tự xếp" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={`${FIELD} mt-2 font-mono`} />
                {built.missing.length > 0 && <p role="status" className={`mt-1.5 text-xs ${WARN}`} data-testid="sign-missing">⚠ Không có trong bảng: <span className="break-all font-mono">{built.missing.join(', ')}</span></p>}
                {built.unlisted.length > 0 && <p className="mt-1.5 text-xs text-fg/60">Chưa gõ nên không ký: <span className="break-all font-mono">{built.unlisted.join(', ')}</span></p>}
              </>
            )}
          </Option>

          <Option name="Trường bỏ ra ngoài" hint="Thường là chính chữ ký. Không phân biệt hoa thường; bấm vào một trường để đưa nó trở lại.">
            <div className="flex flex-wrap items-center gap-2" data-testid="sign-exclude">
              {options.exclude.map((key) => (
                <button key={key} type="button" onClick={() => set({ exclude: options.exclude.filter((k) => k !== key) })} aria-label={`Thôi bỏ ${key}`} className={`flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full border border-accent bg-accent/15 pl-3.5 pr-3 font-mono text-[13px] text-accent-soft ${FOCUS}`}>
                  <span className="truncate">{key}</span><span aria-hidden>×</span>
                </button>
              ))}
              <span className="flex min-w-0 flex-1 basis-40 gap-1.5">
                <input value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addExclude() } }} placeholder="thêm trường" aria-label="Thêm trường cần bỏ" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={`${CELL} flex-1`} />
                <button type="button" onClick={addExclude} disabled={!adding.trim()} className={`min-h-[40px] shrink-0 rounded-lg border border-border bg-background px-3 text-xs text-fg/80 transition-colors hover:border-accent/50 disabled:opacity-40 ${FOCUS}`}>Thêm</button>
              </span>
            </div>
          </Option>

          <Option name="Giá trị rỗng" hint={options.skipEmpty ? 'Tham số không có giá trị sẽ không vào chuỗi ký.' : 'Tham số rỗng vẫn vào chuỗi, dạng key= .'}>
            <Chip on={options.skipEmpty} onClick={() => set({ skipEmpty: !options.skipEmpty })}>Bỏ qua giá trị rỗng</Chip>
          </Option>

          <Option name="Viết giá trị" hint={ENCODING_HINT[options.encoding]}>
            <Switch label="Viết giá trị" value={options.encoding} options={ENCODINGS} onChange={(encoding) => set({ encoding })} />
          </Option>

          <Option name="Dấu nối" hint={options.valuesOnly ? 'Chỉ các giá trị được nối với nhau, không ghi key. Thường đi với dấu | hoặc để trống.' : 'Mặc định là = giữa key với giá trị và & giữa các tham số. Để trống nếu không có dấu nối.'}>
            <div className="flex flex-wrap items-end gap-2">
              <label className={`block w-[5.5rem] ${options.valuesOnly ? 'opacity-40' : ''}`}>
                <span className="mb-1 block text-[11px] text-fg/60">key ↔ giá trị</span>
                <input value={options.pairSep} onChange={(e) => set({ pairSep: e.target.value })} disabled={options.valuesOnly} aria-label="Dấu nối giữa key và giá trị" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={`${CELL} text-center`} />
              </label>
              <label className="block w-[5.5rem]">
                <span className="mb-1 block text-[11px] text-fg/60">giữa tham số</span>
                <input value={options.fieldSep} onChange={(e) => set({ fieldSep: e.target.value })} aria-label="Dấu nối giữa các tham số" spellCheck={false} autoCapitalize="none" autoCorrect="off" className={`${CELL} text-center`} />
              </label>
              <Chip on={options.valuesOnly} onClick={() => set({ valuesOnly: !options.valuesOnly })}>Chỉ nối giá trị</Chip>
            </div>
          </Option>
        </div>
      </Panel>

      <Panel
        title="Chuỗi ký (raw string)"
        aside={<button type="button" onClick={() => copy(built.raw)} disabled={!built.raw} className={`-mr-2 ${QUIET} disabled:opacity-40`}>{copied ? '✓ Đã copy' : 'Copy'}</button>}
      >
        <pre data-testid="sign-raw" className={`max-h-[40vh] overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-background p-3.5 font-mono text-[13px] leading-6 ${built.raw ? 'text-fg' : 'text-fg/45'}`}>{built.raw || 'Chưa có tham số nào để ghép.'}</pre>
        <p className="mt-2 text-xs leading-relaxed text-fg/60">
          <span className="font-mono" data-testid="sign-bytes">{utf8Length(built.raw).toLocaleString('vi-VN')} byte UTF-8</span>. Đây đúng là chuỗi được đem đi ký: so nó với chuỗi bên kia log ra, khác một ký tự là chữ ký khác hẳn.
        </p>
        {verdict && <p role="status" data-testid="sign-verdict-top" className={`mt-2 text-sm font-medium ${verdict.ok ? OK : ERROR}`}>{verdict.text}</p>}
      </Panel>
    </div>
  )
}
