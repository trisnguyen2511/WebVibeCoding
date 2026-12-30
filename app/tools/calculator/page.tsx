'use client'
import { useEffect, useRef, useState } from 'react'
import { UnitConverter } from '@/components/calculator/unit-converter'
import { FOCUS, Panel, QUIET, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { evaluate, isCalculation, parsePaste, press, pretty, prettyExpr } from '@/lib/calculator'

const LS_KEY = 'wv-calc-history'
const MAX_HISTORY = 30

interface Done { expr: string; text: string; carry: string }

function isDone(x: unknown): x is Done {
  return typeof x === 'object' && x !== null && ['expr', 'text', 'carry'].every((k) => typeof (x as Record<string, unknown>)[k] === 'string')
}

const KEYS: { key: string; label: string; name?: string; kind?: 'utility' | 'op' | 'eq' }[] = [
  { key: 'C', label: 'C', name: 'Xoá hết', kind: 'utility' }, { key: '()', label: '( )', name: 'Ngoặc', kind: 'utility' }, { key: '%', label: '%', name: 'Phần trăm', kind: 'utility' }, { key: '/', label: '÷', name: 'Chia', kind: 'op' },
  { key: '7', label: '7' }, { key: '8', label: '8' }, { key: '9', label: '9' }, { key: '*', label: '×', name: 'Nhân', kind: 'op' },
  { key: '4', label: '4' }, { key: '5', label: '5' }, { key: '6', label: '6' }, { key: '-', label: '−', name: 'Trừ', kind: 'op' },
  { key: '1', label: '1' }, { key: '2', label: '2' }, { key: '3', label: '3' }, { key: '+', label: '+', name: 'Cộng', kind: 'op' },
  { key: '0', label: '0' }, { key: '000', label: '000' }, { key: '.', label: '.', name: 'Dấu thập phân' }, { key: '=', label: '=', name: 'Bằng', kind: 'eq' },
]

const KEY_STYLE = {
  utility: 'border border-overlay/[0.06] bg-overlay/[0.08] text-fg/70 hover:bg-overlay/[0.14]',
  op: 'border border-accent/[0.12] bg-accent/[0.10] text-accent-soft hover:bg-accent/[0.22]',
  eq: 'bg-accent text-white hover:bg-accent/85',
  digit: 'border border-overlay/[0.05] bg-overlay/[0.06] text-fg hover:bg-overlay/[0.13]',
}

export default function CalculatorPage() {
  const [expr, setExpr] = useState('')
  /** Set right after "=", until the next key. */
  const [done, setDone] = useState<Done | null>(null)
  const [history, setHistory] = useState<Done[]>([])
  const [note, setNote] = useState('')
  const [mode, setMode] = useState<'calc' | 'units'>('calc')
  /** A conversion carried over from the search box: ?doi=5 inch sang cm */
  const [asked, setAsked] = useState('')
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => {
    const doi = new URLSearchParams(window.location.search).get('doi')
    if (doi !== null) { setMode('units'); setAsked(doi.slice(0, 80)) }
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(LS_KEY) ?? '[]')
      if (Array.isArray(saved)) setHistory(saved.filter(isDone).slice(0, MAX_HISTORY))
    } catch { /* nothing saved, or storage blocked */ }
  }, [])

  function saveHistory(next: Done[]) {
    setHistory(next)
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }

  const live = evaluate(expr)

  function handle(key: string) {
    setNote('')
    if (key === 'C') { setExpr(''); setDone(null); return }
    if (key === '=') {
      if (done || !isCalculation(expr)) return
      if (!live.ok) { setNote(live.error); return }
      const entry = { expr, text: live.text, carry: live.carry }
      setDone(entry)
      if (history[0]?.expr !== expr) saveHistory([entry, ...history].slice(0, MAX_HISTORY))
      return
    }
    if (done) {
      setDone(null)
      // ⌫ goes back to editing; an operator goes on from the result; anything else starts over.
      if (key === '⌫') return
      setExpr(press(/^[-+*/%]$/.test(key) ? done.carry : '', key))
      return
    }
    setExpr(press(expr, key))
  }

  function insert(value: string, isExpression = false) {
    setNote('')
    setDone(null)
    // After an operator the number joins the calculation, otherwise it starts a new one.
    const base = !done && /[-+*/(]$/.test(expr) ? expr : ''
    const wrap = base !== '' && (isExpression || (value.startsWith('-') && !base.endsWith('(')))
    setExpr(wrap ? `${base}(${value})` : base + value)
  }

  function paste(text: string) {
    const value = parsePaste(text)
    if (value) insert(value, isCalculation(value))
    else setNote('Nội dung vừa dán không phải số hay phép tính')
  }

  const actions = useRef({ handle, paste, mode })
  useEffect(() => { actions.current = { handle, paste, mode } })

  useEffect(() => {
    const typing = (e: Event) => /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName) // e.g. the search palette
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e) || actions.current.mode !== 'calc') return
      const tag = (e.target as HTMLElement).tagName
      if (e.key === 'Enter' && (tag === 'BUTTON' || tag === 'A')) return // let the focused control act
      const key = /^[0-9.+\-*/%()=]$/.test(e.key) ? e.key : { ',': '.', x: '*', Enter: '=', Backspace: '⌫', Escape: 'C', Delete: 'C' }[e.key]
      if (!key) return
      actions.current.handle(key)
      e.preventDefault()
      e.stopPropagation() // "/" means divide here, not "open search"
    }
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e) || actions.current.mode !== 'calc') return
      const text = e.clipboardData?.getData('text')
      if (text) actions.current.paste(text)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('paste', onPaste)
    }
  }, [])

  const calculating = isCalculation(expr)
  const main = done ? pretty(done.text) : prettyExpr(expr) || '0'
  const small = done ? `${prettyExpr(done.expr)} =` : calculating && live.ok ? `= ${pretty(live.text)}` : ''
  const result = done ? done.text : live.ok ? live.text : ''
  const size = main.length > 34 ? 'text-lg leading-7' : main.length > 22 ? 'text-2xl leading-8' : main.length > 12 ? 'text-3xl leading-10' : 'text-5xl leading-[1.15]'

  return (
    <ToolShell name="Calculator" icon="🔢" description="Có ngoặc, phần trăm, lịch sử và đổi đơn vị">
      <div className="mx-auto mb-5 max-w-[22rem] md:max-w-3xl">
        <Switch label="Chế độ" value={mode} options={[['calc', 'Máy tính'], ['units', 'Đổi đơn vị']]} onChange={(next) => {
          setMode(next)
          // Back at the keypad, Enter means "=": it must not press the switch again.
          if (next === 'calc' && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        }} />
      </div>
      {mode === 'units' && <UnitConverter asked={asked} />}
      <div className={`mx-auto max-w-[22rem] items-start gap-5 md:max-w-3xl md:grid-cols-[22rem_minmax(0,1fr)] ${mode === 'calc' ? 'grid' : 'hidden'}`}>
        <div>
          <div className="mb-4 rounded-2xl border border-border bg-surface px-5 pb-2 pt-4">
            <p className="flex min-h-[4.5rem] items-end justify-end text-right font-mono font-light tracking-tight text-fg">
              <span role={done ? 'status' : undefined} className={`min-w-0 break-words ${size}`}>{main}</span>
            </p>
            <p className="mt-1 min-h-[1.5rem] break-words text-right font-mono text-sm leading-6 text-fg/60">{small}</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => copy(result)} disabled={!result} className={`-ml-3 disabled:opacity-40 ${QUIET}`}>{copied ? 'Đã copy' : 'Copy kết quả'}</button>
              <p role="status" className="min-w-0 flex-1 text-right text-xs text-red-400 [[data-theme=light]_&]:text-red-700">{note}</p>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => handle('⌫')} disabled={!expr} aria-label="Xoá một ký tự" className={`-mr-3 min-w-[48px] text-lg disabled:opacity-40 ${QUIET}`}>⌫</button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {KEYS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => handle(k.key)}
                // Clicking must not take focus, or a following Enter would press this button again.
                onMouseDown={(e) => e.preventDefault()}
                aria-label={k.name}
                className={`flex h-[3.75rem] touch-manipulation select-none items-center justify-center rounded-2xl font-mono text-xl font-medium transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:active:scale-100 ${FOCUS} ${KEY_STYLE[k.kind ?? 'digit']}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <p className="mt-4 hidden text-center text-xs text-fg/60 [@media(hover:hover)]:block">
            Gõ hoặc dán bằng bàn phím: <span className="font-mono">Enter</span> tính, <span className="font-mono">Esc</span> xoá hết
          </p>
        </div>

        <Panel title="Lịch sử" aside={history.length > 0 && <button type="button" onClick={() => saveHistory([])} className={`-mr-3 ${QUIET}`}>Xoá lịch sử</button>}>
          {history.length === 0 ? (
            <p className="text-sm text-fg/60">Phép tính xong sẽ nằm ở đây, chạm để dùng lại kết quả.</p>
          ) : (
            <ul className="-mx-2 max-h-[26rem] overflow-y-auto">
              {history.map((h, i) => (
                <li key={`${history.length - i}-${h.expr}`}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(h.carry)} className={`w-full rounded-lg px-2 py-2 text-right font-mono transition-colors hover:bg-overlay/[0.06] ${FOCUS}`}>
                    <span className="block break-words text-xs text-fg/60">{prettyExpr(h.expr)} =</span>
                    <span className="block break-words text-base text-fg">{pretty(h.text)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </ToolShell>
  )
}
