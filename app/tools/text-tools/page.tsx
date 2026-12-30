'use client'
import { useEffect, useMemo, useState } from 'react'
import { FIELD, FOCUS, Field, Panel, QUIET, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { MAX_WORD_DIGITS, TRANSFORMS, countText, moneyInWords, numberToWords, transformOf, type TransformId } from '@/lib/text-tools'

const MODES = [['text', 'Văn bản'], ['number', 'Đọc số thành chữ']] as const
type Mode = (typeof MODES)[number][0]
const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-sm leading-relaxed text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const count = (n: number) => n.toLocaleString('vi-VN')

function TextSide() {
  const [text, setText] = useState('')
  const [id, setId] = useState<TransformId>('accents')
  const { copied, copy } = useCopyToClipboard()
  const active = transformOf(id)
  const result = useMemo(() => (active ? active[2](text) : text), [active, text])
  const stats = useMemo(() => countText(text), [text])

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Gõ hoặc dán văn bản vào đây" aria-label="Văn bản gốc" spellCheck={false} className={`${AREA} bg-surface`} />
        <p className="font-mono text-xs text-fg/60">
          {count(stats.characters)} ký tự <span className="font-sans">(không tính khoảng trắng: {count(stats.letters)})</span> · {count(stats.words)} từ · {count(stats.lines)} dòng · {count(stats.bytes)} byte
        </p>
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          {TRANSFORMS.map((group) => (
            <div key={group.group}>
              <p className="mb-2 text-xs text-fg/70">{group.group}</p>
              <div role="group" aria-label={group.group} className="flex flex-wrap gap-2">
                {group.items.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={id === key}
                    onClick={() => setId(key)}
                    className={`min-h-[40px] rounded-full border px-3.5 text-sm transition-colors ${FOCUS} ${group.group === 'Tên trong code' ? 'font-mono text-[13px]' : ''} ${id === key ? 'border-accent bg-accent/15 font-medium text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </div>

      <Panel
        title="Kết quả"
        aside={(
          <span className="flex gap-1.5">
            <button type="button" onClick={() => setText(result)} disabled={!result || result === text} title="Lấy kết quả làm văn bản gốc để xử lý tiếp" className={`${QUIET} whitespace-nowrap border border-border disabled:opacity-40`}>Xử lý tiếp</button>
            <button type="button" onClick={() => copy(result)} disabled={!result} className={`${QUIET} whitespace-nowrap border border-border disabled:opacity-40`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
          </span>
        )}
      >
        <textarea value={result} readOnly rows={9} aria-label="Kết quả" placeholder="Kết quả hiện ở đây" className={AREA} />
      </Panel>
    </div>
  )
}

function NumberSide() {
  const [text, setText] = useState('')
  const [money, setMoney] = useState(true)
  const [even, setEven] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const said = text.trim() ? (money ? moneyInWords(text, even) : numberToWords(text)) : undefined
  const upper = said ? said.toLocaleUpperCase('vi') : ''

  // A number carried over from the search box: ?so=1250000
  useEffect(() => {
    const so = new URLSearchParams(window.location.search).get('so')
    if (so && /^\d{1,21}$/.test(so)) setText(Number(so) < 1e15 ? Number(so).toLocaleString('vi-VN') : so)
  }, [])

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <Field label="Số cần đọc" hint={said === null ? <span role="alert" className={ERROR}>Chỉ đọc được số nguyên, tối đa {MAX_WORD_DIGITS} chữ số. Ví dụ: 1.250.000</span> : undefined}>
          <input value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" placeholder="1.250.000" autoComplete="off" aria-invalid={said === null} className={`${FIELD} font-mono text-lg`} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={money} onClick={() => setMoney(!money)} className={`min-h-[40px] rounded-full border px-4 text-sm transition-colors ${FOCUS} ${money ? 'border-accent bg-accent/15 font-medium text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`}>Là số tiền, thêm “đồng”</button>
          {money && <button type="button" aria-pressed={even} onClick={() => setEven(!even)} className={`min-h-[40px] rounded-full border px-4 text-sm transition-colors ${FOCUS} ${even ? 'border-accent bg-accent/15 font-medium text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`}>Thêm “chẵn”</button>}
        </div>
      </section>

      <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <p className="text-xs text-fg/70">Bằng chữ</p>
        <p className="mt-1.5 min-h-[3.5rem] break-words font-display text-xl font-semibold leading-snug text-fg">{said || '—'}</p>
        {said && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(said)} className={`${QUIET} border border-border`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
            <CopyUpper text={upper} />
          </div>
        )}
        {!said && <p className="text-sm text-fg/60">Dùng khi viết hoá đơn, hợp đồng, phiếu chi, uỷ nhiệm chi.</p>}
      </section>
    </div>
  )
}

function CopyUpper({ text }: { text: string }) {
  const { copied, copy } = useCopyToClipboard()
  return <button type="button" onClick={() => copy(text)} className={`${QUIET} border border-border`}>{copied ? '✓ Đã copy' : 'Copy CHỮ IN HOA'}</button>
}

export default function TextToolsPage() {
  const [mode, setMode] = useState<Mode>('text')
  useEffect(() => { if (new URLSearchParams(window.location.search).has('so')) setMode('number') }, [])
  return (
    <ToolShell name="Văn Bản" icon="🔤" description="Bỏ dấu, đổi hoa thường, xử lý dòng, đọc số thành chữ" wide>
      <div className="space-y-4">
        <div className="md:max-w-md"><Switch label="Làm gì" value={mode} options={MODES} onChange={setMode} /></div>
        {/* Both stay mounted so switching back and forth keeps what was typed. */}
        <div className={mode === 'text' ? '' : 'hidden'}><TextSide /></div>
        <div className={mode === 'number' ? '' : 'hidden'}><NumberSide /></div>
        <p className="text-xs text-fg/60">Xử lý ngay trên máy bạn, văn bản không được gửi đi hay lưu lại.</p>
      </div>
    </ToolShell>
  )
}
