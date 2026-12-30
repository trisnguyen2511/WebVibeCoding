'use client'
import { useState, type FormEvent } from 'react'
import { Chip, FIELD, FOCUS, PRIMARY, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { fromJd, toLunar, weekday } from '@/lib/lunar'
import {
  ICS_YEARS, WEEKDAYS, MAX_REMINDERS, NAME_MAX, buildIcs, countdown, formatDayMonth, formatSolar, nextOccurrences, validDayMonth, type IcsSpan, type Reminder,
} from '@/lib/lunar-events'
import { saveFile } from '@/lib/save-file'

const LEADS: [number, string][] = [[0, 'Đúng ngày'], [1, 'Trước 1 ngày'], [3, 'Trước 3 ngày'], [7, 'Trước 7 ngày']]

const saveIcs = (text: string) => saveFile(new File([text], 'lich-am.ics', { type: 'text/calendar' }))

interface Props {
  reminders: Reminder[]
  today: number
  selected: number
  onChange: (next: Reminder[]) => void
  onShow: (jd: number) => void
  /** Public holidays the calendar file can carry along, with the year they are for. */
  holidays: { year: number; spans: IcsSpan[]; on: boolean; onToggle: (on: boolean) => void }
}

export function Reminders({ reminders, today, selected, onChange, onShow, holidays }: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [lunar, setLunar] = useState(true)
  const [d, setD] = useState('')
  const [m, setM] = useState('')
  const [error, setError] = useState('')
  const [removed, setRemoved] = useState<Reminder | null>(null)
  const [lead, setLead] = useState(1)

  const fill = (asLunar: boolean) => {
    const s = fromJd(selected)
    const at = asLunar ? toLunar(s) : s
    setLunar(asLunar); setD(String(at.d)); setM(String(at.m))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('Nhập tên ngày cần nhớ.'); return }
    if (!validDayMonth(Number(d), Number(m), lunar)) { setError('Ngày hoặc tháng chưa đúng.'); return }
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
    onChange([...reminders, { id, name: name.trim(), d: Number(d), m: Number(m), lunar }])
    setName(''); setError(''); setOpen(false); setRemoved(null)
  }

  const list = reminders
    .map((r) => ({ r, jd: nextOccurrences(r, today, 1)[0] as number | undefined }))
    .sort((a, b) => (a.jd ?? Infinity) - (b.jd ?? Infinity))

  return (
    <Panel
      title="Ngày cần nhớ"
      aside={!open && reminders.length < MAX_REMINDERS && (
        <button type="button" onClick={() => { fill(true); setOpen(true) }} className={SECONDARY}>+ Thêm</button>
      )}
    >
      {open && (
        <form onSubmit={submit} onChange={() => setError('')} className={`space-y-3 ${list.length > 0 ? 'mb-2 border-b border-border pb-4' : ''}`}>
          <label className="block text-xs text-fg/70">
            Tên
            <input autoFocus value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Giỗ ông nội, sinh nhật mẹ…" className={`${FIELD} mt-1`} />
          </label>
          <div className="flex gap-2">
            <Chip on={lunar} onClick={() => (lunar ? undefined : fill(true))}>Âm lịch</Chip>
            <Chip on={!lunar} onClick={() => (lunar ? fill(false) : undefined)}>Dương lịch</Chip>
          </div>
          <div className="flex gap-2">
            {([['Ngày', d, setD], ['Tháng', m, setM]] as const).map(([label, value, set]) => (
              <label key={label} className="min-w-0 flex-1 text-xs text-fg/70">
                {label}
                <input inputMode="numeric" autoComplete="off" maxLength={2} value={value} onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} className={`${FIELD} mt-1 font-mono`} />
              </label>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className={PRIMARY}>Lưu</button>
            <button type="button" onClick={() => { setOpen(false); setError('') }} className={SECONDARY}>Huỷ</button>
          </div>
        </form>
      )}

      {removed && (
        <p role="status" className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-overlay/[0.05] py-1 pl-3.5 pr-1 text-sm text-fg/80">
          <span className="min-w-0 truncate">Đã xoá {removed.name}</span>
          <button type="button" onClick={() => { onChange([...reminders, removed]); setRemoved(null) }} className={QUIET}>Hoàn tác</button>
        </p>
      )}

      {list.length === 0 && !open && (
        <p className="text-sm leading-relaxed text-fg/70">Lưu ngày giỗ, sinh nhật theo âm hoặc dương lịch. Tool tự tính ngày mỗi năm và xuất được sang lịch điện thoại để nhắc.</p>
      )}

      {list.length > 0 && (
        <ul className="divide-y divide-border">
          {list.map(({ r, jd }) => (
            <li key={r.id} className="flex items-center gap-1">
              <button type="button" disabled={jd === undefined} onClick={() => jd !== undefined && onShow(jd)} className={`flex min-h-[60px] min-w-0 flex-1 items-center justify-between gap-3 rounded-lg py-2 text-left ${FOCUS}`}>
                <span className="min-w-0">
                  <span className="block break-words text-sm font-medium text-fg">{r.name}</span>
                  <span className="block text-xs text-fg/60">
                    {formatDayMonth(r)}{jd !== undefined && ` · ${WEEKDAYS[weekday(jd)]}${r.y === undefined || r.lunar ? ` ${formatSolar(fromJd(jd))}` : ''}`}
                  </span>
                </span>
                {jd !== undefined ? <span className="shrink-0 text-xs font-medium text-accent-soft">{countdown(jd - today)}</span> : <span className="shrink-0 text-xs text-fg/60">Đã qua</span>}
              </button>
              <button type="button" aria-label={`Xoá ${r.name}`} onClick={() => { onChange(reminders.filter((x) => x.id !== r.id)); setRemoved(r) }} className={`${QUIET} min-w-[40px] shrink-0`}>✕</button>
            </li>
          ))}
        </ul>
      )}

      {list.length > 0 && (
        <div className="mt-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[9rem] flex-1 text-xs text-fg/70">
              Nhắc lúc 8:00
              <select value={lead} onChange={(e) => setLead(Number(e.target.value))} className={`${FIELD} mt-1`}>
                {LEADS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => saveIcs(buildIcs(reminders, today, lead, new Date(), holidays.on ? holidays.spans : []))} className={PRIMARY}>Xuất sang lịch</button>
          </div>
          {holidays.spans.length > 0 && (
            <label className="mt-1 flex min-h-[44px] items-center gap-2.5 text-sm text-fg/80">
              <input type="checkbox" checked={holidays.on} onChange={(e) => holidays.onToggle(e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
              Kèm {holidays.spans.length} kỳ nghỉ lễ {holidays.year}
            </label>
          )}
          <p className="mt-2 text-xs leading-relaxed text-fg/60">
            File .ics có sẵn {ICS_YEARS} năm tới, mở bằng app Lịch trên máy. Vài app lịch có thể dùng giờ nhắc mặc định của riêng nó.
          </p>
        </div>
      )}
    </Panel>
  )
}
