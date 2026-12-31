'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Chip, FIELD, FOCUS, Field, PRIMARY, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  EXPORT_FILES, EXPORT_FORMATS, FIELD_TYPES, FORMATS, MAX_FIELDS, MAX_ROWS, PRESETS, PREVIEW_ROWS, STORAGE_KEY,
  columnKeys, decodeSetup, encodeSetup, exportText, fieldInfo, generateRows, listValues, makeField, presetFields, readSetup, todayInVietnam,
  type Cell, type Field as DataField, type FieldOptions, type FieldType, type KeyCase, type Setup,
} from '@/lib/fake-data'
import { CARRIERS } from '@/lib/fake-data-vn'
import { randomInt } from '@/lib/password'
import { saveFile } from '@/lib/save-file'

const NOTE = 'text-xs leading-relaxed text-fg/60'
const WARN = 'text-xs leading-relaxed text-amber-300 [[data-theme=light]_&]:text-amber-800'
const ICON = `flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-fg/70 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-30 ${FOCUS}`
const KEY_CASES = [['snake', 'snake_case'], ['camel', 'camelCase']] as const
const ROW_CHOICES = [10, 20, 100, 1000]
const ACCENT_TYPES: readonly FieldType[] = ['fullName', 'address', 'province', 'company', 'jobTitle', 'lorem']
const AGE_TYPES: readonly FieldType[] = ['birthDate', 'age', 'cccd']
const RANGE_TYPES: readonly FieldType[] = ['amount', 'integer', 'decimal']
const SEED_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'

const newSeed = () => Array.from({ length: 6 }, () => SEED_LETTERS[randomInt(SEED_LETTERS.length)]).join('')
const group = (n: number) => n.toLocaleString('vi-VN')

/** A number box that lets the person clear it and type freely; only real numbers are passed on. */
function NumberBox({ value, onChange, min, max, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const [text, setText] = useState(String(value))
  const last = useRef(value)
  useEffect(() => {
    if (last.current !== value) { last.current = value; setText(String(value)) }
  }, [value])
  return (
    <input
      value={text}
      inputMode="decimal"
      aria-label={label}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value.replace(',', '.'))
        if (e.target.value.trim() === '' || !Number.isFinite(n)) return
        const fit = Math.min(max ?? n, Math.max(min ?? n, n))
        last.current = fit
        onChange(fit)
      }}
      onBlur={() => setText(String(last.current))}
      className={`${FIELD} font-mono`}
    />
  )
}

function Pair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5">{children}</div>
}

interface EditorProps {
  field: DataField
  setup: Setup
  change: (opts: Partial<FieldOptions>) => void
  rename: (key: string) => void
  setAges: (ageMin: number, ageMax: number) => void
}

function FieldEditor({ field, setup, change, rename, setAges }: EditorProps) {
  const { type, opts } = field
  const formats = FORMATS[type]
  const info = fieldInfo(type)
  return (
    <div className="space-y-3 border-t border-border px-3 pb-3.5 pt-3">
      <Field label="Tên cột khi xuất" hint={field.key.trim() ? 'Tên tự đặt được giữ nguyên, không đổi theo snake_case / camelCase.' : undefined}>
        <input value={field.key} onChange={(e) => rename(e.target.value)} placeholder={info.key} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${FIELD} font-mono`} />
      </Field>

      {formats && (
        <Field label="Kiểu hiển thị">
          <select value={opts.format} onChange={(e) => change({ format: e.target.value })} className={`${FIELD} font-mono`}>
            {formats.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </Field>
      )}

      {type === 'phone' && (
        <Field label="Nhà mạng" hint="Đầu số theo dải cấp cho từng nhà mạng. Số sinh ngẫu nhiên — có thể trùng số của ai đó, đừng nhắn hay gọi thật.">
          <select value={opts.carrier} onChange={(e) => change({ carrier: CARRIERS.find(([id]) => id === e.target.value)?.[0] ?? 'all' })} className={FIELD}>
            <option value="all">Tất cả (Viettel nhiều nhất)</option>
            {CARRIERS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </Field>
      )}

      {type === 'email' && opts.format === 'real' && (
        <p className={WARN}>Hệ thống test có gửi mail thật? Chọn <span className="font-mono">example.com</span> để không gửi nhầm cho ai.</p>
      )}

      {AGE_TYPES.includes(type) && (
        <div>
          <p className="mb-1.5 text-xs text-fg/70">Độ tuổi (dùng chung cho cả dòng)</p>
          <Pair>
            <NumberBox label="Tuổi nhỏ nhất" value={setup.ageMin} min={0} max={100} onChange={(n) => setAges(Math.round(n), setup.ageMax)} />
            <NumberBox label="Tuổi lớn nhất" value={setup.ageMax} min={0} max={100} onChange={(n) => setAges(setup.ageMin, Math.round(n))} />
          </Pair>
          <p className={`${NOTE} mt-1.5`}>Tuổi tính theo năm nay: cùng seed thì ngày sinh giữ nguyên suốt năm, sang năm mới sẽ lùi theo.</p>
        </div>
      )}

      {RANGE_TYPES.includes(type) && (
        <div>
          <p className="mb-1.5 text-xs text-fg/70">{type === 'amount' ? 'Từ – đến (đồng, làm tròn 1.000đ)' : 'Từ – đến'}</p>
          <Pair>
            <NumberBox label="Nhỏ nhất" value={opts.min} onChange={(n) => change({ min: n })} />
            <NumberBox label="Lớn nhất" value={opts.max} onChange={(n) => change({ max: n })} />
          </Pair>
          {type === 'amount' && <p className={`${NOTE} mt-1.5 font-mono`}>{group(Math.min(opts.min, opts.max))} – {group(Math.max(opts.min, opts.max))} đ</p>}
        </div>
      )}

      {type === 'decimal' && (
        <Field label="Số chữ số sau dấu phẩy">
          <NumberBox label="Số chữ số sau dấu phẩy" value={opts.decimals} min={0} max={6} onChange={(n) => change({ decimals: Math.round(n) })} />
        </Field>
      )}

      {type === 'orderCode' && (
        <Field label="Tiền tố" hint="Mã có dạng tiền tố-ngày-số thứ tự. Ngày lấy theo cột “Thời điểm” của dòng nếu có.">
          <input value={opts.prefix} onChange={(e) => change({ prefix: e.target.value })} maxLength={12} autoComplete="off" spellCheck={false} className={`${FIELD} font-mono`} />
        </Field>
      )}

      {(type === 'timestamp' || type === 'orderCode') && (
        <div className="grid gap-3 min-[480px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Field label="Từ ngày"><input type="date" value={opts.from} onChange={(e) => e.target.value && change({ from: e.target.value })} className={`${FIELD} font-mono`} /></Field>
          <Field label="Đến ngày"><input type="date" value={opts.to} onChange={(e) => e.target.value && change({ to: e.target.value })} className={`${FIELD} font-mono`} /></Field>
        </div>
      )}

      {type === 'timestamp' && <Chip on={opts.sorted} onClick={() => change({ sorted: !opts.sorted })}>Xếp các dòng từ cũ đến mới</Chip>}

      {type === 'status' && (
        <Field label="Các giá trị (mỗi dòng một giá trị)" hint={`${listValues(opts.list).length} giá trị. Viết lặp lại một giá trị để nó ra nhiều hơn.`}>
          <textarea value={opts.list} onChange={(e) => change({ list: e.target.value })} rows={4} maxLength={4000} spellCheck={false} className="block w-full resize-y rounded-xl border border-border bg-background p-3 font-mono text-sm leading-relaxed text-fg outline-none transition-colors focus:border-accent" />
        </Field>
      )}

      {type === 'boolean' && (
        <Field label="Tỉ lệ ra true (%)">
          <NumberBox label="Tỉ lệ ra true" value={opts.truePercent} min={0} max={100} onChange={(n) => change({ truePercent: n })} />
        </Field>
      )}

      {ACCENT_TYPES.includes(type) && <Chip on={opts.noAccent} onClick={() => change({ noAccent: !opts.noAccent })}>Không dấu</Chip>}

      {type === 'address' && <p className={NOTE}>Tỉnh, quận/huyện theo đơn vị hành chính trước khi sắp xếp lại năm 2025; phường/xã ghép cho giống, không tra được trên bản đồ.</p>}
      {type === 'bankAccount' && <p className={NOTE}>Dãy 9–13 chữ số ngẫu nhiên, không phải tài khoản có thật. Thêm cột “Ngân hàng” để có tên ngân hàng đi kèm.</p>}
      {type === 'cccd' && <p className={WARN}>Chỉ là số test: 12 chữ số đúng cấu trúc (mã tỉnh, giới tính, năm sinh khớp với dòng), phần còn lại ngẫu nhiên. Không phải số CCCD của ai, đừng dùng làm giấy tờ.</p>}
      {type === 'company' && <p className={NOTE}>Tên ghép ngẫu nhiên theo kiểu đặt tên thường gặp, có thể vô tình trùng một công ty có thật.</p>}
    </div>
  )
}

function Preview({ keys, rows, fields }: { keys: string[]; rows: Cell[][]; fields: DataField[] }) {
  return (
    <div className="max-h-[26rem] overflow-auto overscroll-x-contain rounded-xl border border-border bg-background" tabIndex={0} role="region" aria-label="Bảng dữ liệu mẫu">
      <table className="w-max min-w-full border-collapse font-mono text-xs">
        <thead>
          <tr>
            {keys.map((key, i) => <th key={fields[i].id} scope="col" className="sticky top-0 whitespace-nowrap border-b border-border bg-surface px-3 py-2.5 text-left font-medium text-accent-soft">{key}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-border/60 last:border-0">
              {row.map((value, i) => (
                <td key={fields[i].id} className={`max-w-[22rem] truncate whitespace-nowrap px-3 py-2 text-fg/90 ${typeof value === 'number' ? 'text-right tabular-nums' : ''}`} title={typeof value === 'string' && value.length > 40 ? value : undefined}>
                  {String(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Generator({ initial, today }: { initial: Setup; today: string }) {
  const [setup, setSetup] = useState(initial)
  const [autoSeed, setAutoSeed] = useState(newSeed)
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [saved, setSaved] = useState(false)
  const counter = useRef(0)
  const { copied, copy } = useCopyToClipboard()
  const link = useCopyToClipboard()
  const { fields } = setup
  const patch = (part: Partial<Setup>) => setSetup((s) => ({ ...s, ...part }))
  const setFields = (next: DataField[]) => patch({ fields: next })

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(setup)) } catch { /* storage full or blocked: the setup just is not remembered */ }
  }, [setup])

  const seed = setup.seed.trim() || autoSeed
  // Renaming a column must not rebuild a thousand rows on every key press.
  const shape = JSON.stringify(fields.map((f) => [f.type, f.opts]))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => generateRows({ fields, rows: setup.rows, seed, ageMin: setup.ageMin, ageMax: setup.ageMax }, today), [shape, setup.rows, seed, setup.ageMin, setup.ageMax, today])
  const keys = useMemo(() => columnKeys(fields, setup.keyCase), [fields, setup.keyCase])
  const text = useMemo(() => (fields.length ? exportText(setup.format, setup.table, keys, rows) : ''), [fields.length, setup.format, setup.table, keys, rows])
  const shown = text.replace(/^\uFEFF/, '')
  const cut = shown.length > 6000

  const move = (i: number, by: number) => {
    const next = fields.slice()
    const [item] = next.splice(i, 1)
    next.splice(i + by, 0, item)
    setFields(next)
  }
  const update = (id: string, part: Partial<DataField>) => setFields(fields.map((f) => (f.id === id ? { ...f, ...part } : f)))
  const add = (type: FieldType) => {
    counter.current += 1
    const field = makeField(type, `f${Date.now().toString(36)}${counter.current}`, today)
    setFields([...fields, field])
    if (FORMATS[type] || type === 'status' || RANGE_TYPES.includes(type)) setOpen(field.id)
  }
  const applyPreset = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) return
    patch({ fields: presetFields(id, today), table: preset.table })
    setOpen(null)
  }
  // The link pins the seed in use, so whoever opens it sees these very rows.
  const copyLink = () => link.copy(`${window.location.origin}${window.location.pathname}#s=${encodeSetup({ ...setup, seed }, today)}`)
  const download = async () => {
    const file = EXPORT_FILES[setup.format]
    const name = (setup.table.trim() || 'du-lieu-mau').replace(/[^\w.-]+/g, '_')
    if (await saveFile(new File([text], `${name}.${file.extension}`, { type: `${file.mime};charset=utf-8` }))) {
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
  }

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-fg/80">
        Dữ liệu bịa để test, không phải của người thật. Tạo ngay trên máy bạn, không gửi đi đâu.
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-4">
          <Panel title="Mẫu có sẵn">
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => <button key={p.id} type="button" onClick={() => applyPreset(p.id)} className={`${SECONDARY} rounded-full`}>{p.label}</button>)}
            </div>
          </Panel>

          <Panel title="Trường dữ liệu" aside={<span className="font-mono text-xs text-fg/60">{fields.length} cột</span>}>
            {fields.length === 0 && <p className="mb-3 text-sm text-fg/60">Chưa có trường nào. Chọn một mẫu ở trên hoặc thêm trường bên dưới.</p>}
            <ol className="space-y-2">
              {fields.map((field, i) => {
                const info = fieldInfo(field.type)
                const isOpen = open === field.id
                return (
                  <li key={field.id} className={`rounded-xl border bg-background ${isOpen ? 'border-accent/60' : 'border-border'}`}>
                    <div className="flex items-center gap-0.5 pl-3 pr-1">
                      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : field.id)} className={`min-h-[52px] min-w-0 flex-1 rounded-lg py-1.5 text-left ${FOCUS}`}>
                        <span className="block truncate text-sm font-medium text-fg">{info.label}</span>
                        <span className="block truncate font-mono text-xs text-fg/60">{keys[i]} <span className="font-sans text-accent-soft">· {isOpen ? 'đóng' : 'sửa'}</span></span>
                      </button>
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Đưa ${info.label} lên`} className={ICON}>↑</button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Đưa ${info.label} xuống`} className={ICON}>↓</button>
                      <button type="button" onClick={() => setFields(fields.filter((f) => f.id !== field.id))} aria-label={`Bỏ ${info.label}`} className={ICON}>✕</button>
                    </div>
                    {isOpen && (
                      <FieldEditor
                        field={field}
                        setup={setup}
                        change={(opts) => update(field.id, { opts: { ...field.opts, ...opts } })}
                        rename={(key) => update(field.id, { key })}
                        setAges={(ageMin, ageMax) => patch({ ageMin, ageMax })}
                      />
                    )}
                  </li>
                )
              })}
            </ol>

            <div className="mt-3">
              <button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)} disabled={fields.length >= MAX_FIELDS} className={`${SECONDARY} w-full`}>
                {adding ? 'Xong' : '+ Thêm trường'}
              </button>
              {adding && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {FIELD_TYPES.map((t) => (
                    <button key={t.type} type="button" onClick={() => add(t.type)} disabled={fields.length >= MAX_FIELDS} className={`min-h-[40px] rounded-full border border-border bg-background px-3.5 text-sm text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`}>
                      + {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4">
          <Panel title="Tạo dữ liệu">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Field label={`Số dòng (1–${group(MAX_ROWS)})`}>
                  <NumberBox label="Số dòng" value={setup.rows} min={1} max={MAX_ROWS} onChange={(n) => patch({ rows: Math.max(1, Math.round(n)) })} />
                </Field>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ROW_CHOICES.map((n) => (
                    <button key={n} type="button" aria-pressed={setup.rows === n} onClick={() => patch({ rows: n })} className={`min-h-[40px] rounded-full border px-3.5 font-mono text-xs transition-colors ${FOCUS} ${setup.rows === n ? 'border-accent bg-accent/15 text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`}>{group(n)}</button>
                  ))}
                </div>
              </div>
              <div>
                <Field label="Seed (cùng seed → cùng dữ liệu)">
                  <input value={setup.seed} onChange={(e) => patch({ seed: e.target.value })} placeholder="Để trống = ngẫu nhiên" maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${FIELD} font-mono`} />
                </Field>
                {setup.seed.trim() ? (
                  <p className={`${NOTE} mt-2`}>Cùng seed và cùng cách chọn trường thì máy nào cũng ra đúng bộ này.</p>
                ) : (
                  <p className={`${NOTE} mt-1 flex flex-wrap items-center gap-x-2`}>
                    <span>Seed lần này: <span className="font-mono text-fg">{autoSeed}</span></span>
                    <button type="button" onClick={() => patch({ seed: autoSeed })} className={`${QUIET} -ml-1 text-accent-soft`}>Giữ seed này</button>
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 grid gap-2.5 sm:flex">
              <button type="button" onClick={() => { setAutoSeed(newSeed()); patch({ seed: '' }) }} className={PRIMARY}>
                {setup.seed.trim() ? 'Bỏ seed và tạo bộ khác' : 'Tạo lại'}
              </button>
              <button type="button" onClick={copyLink} disabled={fields.length === 0} title="Ai mở link cũng thấy đúng bộ dữ liệu này" className={SECONDARY}>
                {link.copied ? '✓ Đã copy link' : 'Copy link bộ này'}
              </button>
            </div>
            <p className={`${NOTE} mt-2`}>Link chỉ chứa cách chọn trường và seed. Người mở link tự tạo lại đúng bộ này trên máy họ.</p>
          </Panel>

          <Panel title="Xem thử" aside={<span className="font-mono text-xs text-fg/60">{rows.length > PREVIEW_ROWS ? `${PREVIEW_ROWS} / ${group(rows.length)} dòng` : `${rows.length} dòng`}</span>}>
            {fields.length === 0 ? <p className="text-sm text-fg/60">Thêm ít nhất một trường để thấy dữ liệu.</p> : <Preview keys={keys} rows={rows.slice(0, PREVIEW_ROWS)} fields={fields} />}
            {rows.length > PREVIEW_ROWS && <p className={`${NOTE} mt-2`}>Bảng chỉ hiện {PREVIEW_ROWS} dòng đầu; khi copy hoặc tải về là đủ {group(rows.length)} dòng.</p>}
          </Panel>

          <Panel title="Xuất">
            <div className="space-y-3">
              <Switch label="Định dạng xuất" value={setup.format} options={EXPORT_FORMATS} onChange={(format) => patch({ format })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs text-fg/70">Kiểu tên cột</p>
                  <Switch<KeyCase> label="Kiểu tên cột" value={setup.keyCase} options={KEY_CASES} onChange={(keyCase) => patch({ keyCase })} />
                </div>
                <Field label={setup.format === 'sql' ? 'Tên bảng' : 'Tên bảng (dùng cho SQL và tên file)'}>
                  <input value={setup.table} onChange={(e) => patch({ table: e.target.value })} placeholder="my_table" maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${FIELD} font-mono`} />
                </Field>
              </div>
              <pre tabIndex={0} aria-label="Nội dung xuất" className="max-h-72 overflow-auto rounded-xl border border-border bg-background p-3.5 font-mono text-xs leading-relaxed text-fg/90">{cut ? `${shown.slice(0, 6000)}\n…` : shown || '—'}</pre>
              {cut && <p className={NOTE}>Đang xem phần đầu. Copy và tải về lấy toàn bộ {group(rows.length)} dòng.</p>}
              {setup.format === 'csv' && <p className={NOTE}>File tải về có BOM để Excel đọc đúng tiếng Việt. Excel tự bỏ số 0 đầu của số điện thoại — nhập bằng Data → From Text nếu cần giữ.</p>}
              <div className="grid grid-cols-2 gap-2.5 sm:flex">
                <button type="button" onClick={() => copy(shown)} disabled={!shown} className={PRIMARY}>{copied ? '✓ Đã copy' : `Copy ${setup.format.toUpperCase()}`}</button>
                <button type="button" onClick={download} disabled={!shown} className={SECONDARY}>{saved ? '✓ Đã lưu' : `Tải .${EXPORT_FILES[setup.format].extension}`}</button>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

export default function FakeDataPage() {
  const [start, setStart] = useState<{ setup: Setup; today: string } | null>(null)
  const read = useRef(false)

  // Read after mount: today's date and the saved setup are only known in the browser.
  useEffect(() => {
    // Once only: the link is removed from the address after reading, so a second pass would lose it.
    if (read.current) return
    read.current = true
    const today = todayInVietnam()
    let raw: unknown = null
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') } catch { /* garbage in storage: start from the default */ }
    // A link from a teammate (#s=…) wins over what was saved here; the address is then cleaned up.
    const shared = /^#s=(.+)$/.exec(window.location.hash)
    const fromLink = shared ? decodeSetup(shared[1], today) : null
    if (shared) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setStart({ setup: fromLink ?? readSetup(raw, today), today })
  }, [])

  return (
    <ToolShell name="Dữ Liệu Mẫu" icon="🧪" description="Dữ liệu test kiểu Việt Nam: họ tên, số điện thoại, địa chỉ… xuất JSON, CSV, SQL" wide>
      {start ? <Generator initial={start.setup} today={start.today} /> : <p className="py-10 text-center text-sm text-fg/60">Đang mở…</p>}
    </ToolShell>
  )
}
