'use client'
import { useEffect, useState } from 'react'
import { Chip, FIELD, FOCUS, Field, Panel, QUIET } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { pretty } from '@/lib/calculator'
import { UNIT_GROUPS, convert, readConversion, readNumber, showNumber } from '@/lib/units'

const SELECT = `${FIELD} font-mono [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]`
/** What a group opens with: a pair people actually convert. */
const OPENING: [from: string, to: string][] = [['inch', 'cm'], ['lb', 'kg'], ['ha', 'm²'], ['gallon', 'lít'], ['GB', 'MB'], ['phút', 'giờ'], ['mph', 'km/h'], ['°F', '°C']]

function Row({ sign, name, value, on, onPick }: { sign: string; name: string; value: number | null; on: boolean; onPick: () => void }) {
  const { copied, copy } = useCopyToClipboard(1000)
  const text = value === null ? '' : showNumber(value, 8)
  return (
    <li className={`flex items-center gap-2 rounded-lg px-2 ${on ? 'bg-accent/10' : ''}`}>
      <button type="button" onClick={onPick} aria-pressed={on} aria-label={`Đổi sang ${name}`} className={`min-h-[44px] w-28 shrink-0 truncate text-left text-sm ${on ? 'font-medium text-accent-soft' : 'text-fg/70 hover:text-fg'} ${FOCUS}`}>{name}</button>
      <button type="button" onClick={() => text && copy(text)} disabled={!text} aria-label={`Copy ${text} ${sign}`} className={`min-h-[44px] min-w-0 flex-1 break-all text-right font-mono text-sm text-fg disabled:text-fg/40 ${FOCUS}`}>
        {copied ? 'Đã copy' : text ? pretty(text) : '—'}
      </button>
    </li>
  )
}

/** One amount in every unit of its kind. `asked` is a sentence carried over from the search box ("5 inch sang cm"). */
export function UnitConverter({ asked }: { asked: string }) {
  const [group, setGroup] = useState(0)
  const [from, setFrom] = useState(OPENING[0][0])
  const [to, setTo] = useState(OPENING[0][1])
  const [text, setText] = useState('1')
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => {
    const c = asked ? readConversion(asked) : null
    if (!c) return
    setGroup(c.group)
    setFrom(c.from)
    setTo(c.to)
    setText(showNumber(c.value, 12))
  }, [asked])

  const units = UNIT_GROUPS[group].units
  const value = text.trim() ? readNumber(text.trim().replace(/^−/, '-')) : null
  const result = value === null ? null : convert(value, from, to)
  const shown = result === null ? '' : showNumber(result, 8)
  const one = convert(1, from, to)
  const back = convert(1, to, from)
  const bad = text.trim() !== '' && (value === null || result === null)

  function pickGroup(index: number) {
    setGroup(index)
    setFrom(OPENING[index][0])
    setTo(OPENING[index][1])
  }

  return (
    <div className="mx-auto max-w-[22rem] space-y-4 md:max-w-3xl">
      <div role="group" aria-label="Loại đơn vị" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden">
        {UNIT_GROUPS.map((g, i) => <span key={g.label} className="shrink-0"><Chip on={group === i} onClick={() => pickGroup(i)}>{g.label}</Chip></span>)}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <Field label="Số cần đổi" hint={bad ? <span role="alert" className="text-red-400 [[data-theme=light]_&]:text-red-700">{value === null ? 'Chưa đọc được số. Ví dụ: 5, 1,5 hoặc 1.250,5' : 'Không có lượng nào như vậy'}</span> : undefined}>
            <input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" autoComplete="off" aria-invalid={bad} className={`${FIELD} font-mono text-lg`} />
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <Field label="Từ">
              <select value={from} onChange={(e) => setFrom(e.target.value)} className={SELECT}>{units.map((u) => <option key={u.sign} value={u.sign}>{u.name}</option>)}</select>
            </Field>
            <button type="button" onClick={() => { setFrom(to); setTo(from) }} aria-label="Đảo chiều đổi" title="Đảo chiều" className={`h-11 w-11 rounded-xl border border-border bg-background text-base text-fg/80 transition-colors hover:border-accent/50 ${FOCUS}`}>⇄</button>
            <Field label="Sang">
              <select value={to} onChange={(e) => setTo(e.target.value)} className={SELECT}>{units.map((u) => <option key={u.sign} value={u.sign}>{u.name}</option>)}</select>
            </Field>
          </div>
          <div className="rounded-xl border border-border bg-background px-4 py-3">
            <p role="status" className="min-h-[2.5rem] break-all text-right font-mono text-3xl font-light leading-10 tracking-tight text-fg">{shown ? pretty(shown) : '—'} <span className="text-base text-fg/60">{to}</span></p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <button type="button" onClick={() => copy(shown)} disabled={!shown} className={`-ml-3 disabled:opacity-40 ${QUIET}`}>{copied ? 'Đã copy' : 'Copy kết quả'}</button>
              {from !== to && one !== null && back !== null && group !== 7 && (
                <p className="min-w-0 text-right font-mono text-xs text-fg/60">{one >= 1 ? `1 ${from} = ${pretty(showNumber(one))} ${to}` : `1 ${to} = ${pretty(showNumber(back))} ${from}`}</p>
              )}
            </div>
          </div>
        </div>

        <Panel title={`${value !== null && result !== null ? `${pretty(showNumber(value, 8))} ${from}` : 'Số đó'} bằng`}>
          <ul className="-mx-2">
            {units.filter((u) => u.sign !== from).map((u) => (
              <Row key={u.sign} sign={u.sign} name={u.name} value={value === null ? null : convert(value, from, u.sign)} on={u.sign === to} onPick={() => setTo(u.sign)} />
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
