'use client'
import { useMemo, useState } from 'react'
import { Chip, FIELD, FOCUS, Field, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { isoToJd, jdToIso } from '@/lib/date-time'
import {
  MAX_RANGE, PURPOSES, defaultRange, findGoodDays, goodDayReminder, hoursLabel, lunarLabel, purposeOf, reasons, shareLine,
  type DayReading, type Purpose,
} from '@/lib/good-days'
import { MAX_YEAR, MIN_YEAR, dayName, weekday } from '@/lib/lunar'
import { WEEKDAYS, countdown, formatSolar, type Reminder } from '@/lib/lunar-events'

const LIMITS = { min: `${MIN_YEAR}-01-01`, max: `${MAX_YEAR}-12-31` }
const PAGE = 10

/** What the address asked for: ?tu=2027-02-01&den=2027-02-28&viec=opening */
export interface GoodDaysStart { from?: number; to?: number; purpose?: Purpose }

interface Props {
  today: number
  start: GoodDaysStart
  reminders: Reminder[]
  /** True once saving a reminder failed because the list is full. */
  full: boolean
  onShow: (jd: number) => void
  /** False when the list of days to remember is full. */
  onRemember: (items: Omit<Reminder, 'id'>[]) => boolean
}

function Day({ day, purpose, today, saved, onShow, onSave }: { day: DayReading; purpose: Purpose; today: number; saved: boolean; onShow: (jd: number) => void; onSave: () => void }) {
  const { copied, copy } = useCopyToClipboard()
  const { why, fit, caution } = reasons(day, purpose)
  const title = `${WEEKDAYS[weekday(day.jd)]} ${formatSolar(day.solar)}`
  return (
    <li className="py-3 first:pt-0">
      <button type="button" onClick={() => onShow(day.jd)} aria-label={`Xem trên lịch: ${title}`} className={`-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1 text-left transition-colors hover:bg-overlay/[0.05] ${FOCUS}`}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-sm font-semibold text-fg">{WEEKDAYS[weekday(day.jd)]} <span className="font-mono">{formatSolar(day.solar)}</span></span>
          <span className="shrink-0 whitespace-nowrap text-xs text-fg/60">{countdown(day.jd - today)} <span aria-hidden="true">›</span></span>
        </span>
        <span className="block text-sm text-fg/70">{lunarLabel(day.lunar)} âm · ngày {dayName(day.jd)}</span>
      </button>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg">
        <span><span aria-hidden="true" className="mr-1 text-accent-soft">✦</span>{why}</span>
        {fit === 'favoured' && <span className="whitespace-nowrap rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent-soft">Trực hợp {purposeOf(purpose).noun}</span>}
      </p>
      {caution && <p className="mt-0.5 text-xs text-fg/70">Lưu ý: {caution}.</p>}
      <p className="mt-1 text-xs leading-relaxed text-fg/60">Giờ hoàng đạo: <span className="font-mono text-fg/80">{hoursLabel(day.jd)}</span></p>
      <div className="-mx-2 mt-0.5 flex flex-wrap">
        <button type="button" onClick={() => copy(shareLine(day, purpose))} aria-label={`Copy: ${title}`} className={QUIET}>{copied ? 'Đã copy ✓' : 'Copy'}</button>
        <button type="button" onClick={onSave} disabled={saved} aria-label={`Lưu vào ngày cần nhớ: ${title}`} className={`${QUIET} disabled:opacity-70`}>{saved ? 'Đã lưu ✓' : 'Lưu nhắc'}</button>
      </div>
    </li>
  )
}

export function GoodDays({ today, start, reminders, full, onShow, onRemember }: Props) {
  const usual = defaultRange(today)
  // Kept as typed: a date half filled in is an empty string.
  const [fromIso, setFromIso] = useState(jdToIso(start.from ?? usual.from))
  const [toIso, setToIso] = useState(jdToIso(start.to ?? usual.to))
  const [purpose, setPurpose] = useState<Purpose>(start.purpose ?? 'general')
  const [weekendOnly, setWeekendOnly] = useState(false)
  const [skipAvoided, setSkipAvoided] = useState(true)
  const [favouredOnly, setFavouredOnly] = useState(false)
  const [shown, setShown] = useState(PAGE)

  const [from, to] = [isoToJd(fromIso), isoToJd(toIso)]
  const missing = from === null || to === null
  const days = useMemo(
    () => (from === null || to === null ? [] : findGoodDays(from, to, { weekendOnly, skipAvoided, favouredOnly, purpose })),
    [from, to, weekendOnly, skipAvoided, favouredOnly, purpose],
  )
  const noun = purposeOf(purpose).noun
  const backwards = !missing && to < from
  const cut = !missing && to - from + 1 > MAX_RANGE
  const isUsual = from === usual.from && to === usual.to
  // Any new question starts the list from its top again.
  const ask = (change: () => void) => { change(); setShown(PAGE) }
  const saved = (day: DayReading) => {
    const want = goodDayReminder(day, purpose)
    return reminders.some((r) => r.name === want.name && r.d === want.d && r.m === want.m && r.y === want.y && !r.lunar)
  }

  return (
    <>
      <Panel title="Chọn ngày">
        <p className="text-sm leading-relaxed text-fg/70">Tìm ngày hoàng đạo theo lịch dân gian cho việc bạn định làm.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Việc định làm">
          {PURPOSES.map((p) => <Chip key={p.id} on={purpose === p.id} onClick={() => ask(() => setPurpose(p.id))}>{p.label}</Chip>)}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Field label="Từ ngày">
            <input type="date" {...LIMITS} value={fromIso} onChange={(e) => ask(() => setFromIso(e.target.value))} className={`${FIELD} px-2.5 font-mono`} />
          </Field>
          <Field label="Đến ngày">
            <input type="date" {...LIMITS} value={toIso} onChange={(e) => ask(() => setToIso(e.target.value))} className={`${FIELD} px-2.5 font-mono`} />
          </Field>
        </div>
        {!isUsual && (
          <button type="button" onClick={() => ask(() => { setFromIso(jdToIso(usual.from)); setToIso(jdToIso(usual.to)) })} className={`${QUIET} -ml-3 mt-1`}>Về mặc định: hôm nay đến 30 ngày sau Tết</button>
        )}
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lọc ngày">
          <Chip on={skipAvoided} onClick={() => ask(() => setSkipAvoided(!skipAvoided))}>Bỏ Tam nương, Nguyệt kỵ</Chip>
          <Chip on={weekendOnly} onClick={() => ask(() => setWeekendOnly(!weekendOnly))}>Chỉ cuối tuần</Chip>
          <Chip on={favouredOnly} onClick={() => ask(() => setFavouredOnly(!favouredOnly))}>Chỉ ngày trực hợp {noun}</Chip>
        </div>
        {full && <p role="alert" className="mt-3 text-sm text-red-500 [[data-theme=light]_&]:text-red-700">Danh sách ngày cần nhớ đã đầy, hãy xoá bớt rồi lưu lại.</p>}
      </Panel>

      <Panel title={purpose === 'general' ? 'Ngày hoàng đạo' : `Ngày ${noun}`} aside={!backwards && !missing && <span className="text-xs text-fg/60" aria-live="polite"><span className="font-mono text-sm font-semibold text-fg">{days.length}</span> ngày</span>}>
        {missing ? (
          <p className="text-sm leading-relaxed text-fg/70">Hãy chọn đủ ngày bắt đầu và ngày kết thúc.</p>
        ) : backwards ? (
          <p role="alert" className="text-sm leading-relaxed text-fg/70">Ngày kết thúc đang đứng trước ngày bắt đầu. Hãy chọn lại khoảng ngày.</p>
        ) : days.length === 0 ? (
          <p className="text-sm leading-relaxed text-fg/70">Không có ngày nào trong khoảng này khớp với các lựa chọn trên. Thử nới khoảng ngày hoặc bỏ bớt một lựa chọn.</p>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {days.slice(0, shown).map((day) => (
                <Day key={day.jd} day={day} purpose={purpose} today={today} saved={saved(day)} onShow={onShow} onSave={() => onRemember([goodDayReminder(day, purpose)])} />
              ))}
            </ul>
            {days.length > shown && (
              <button type="button" onClick={() => setShown(shown + PAGE * 2)} className={`${SECONDARY} mt-1 w-full`}>Xem thêm {Math.min(PAGE * 2, days.length - shown)} ngày (còn {days.length - shown})</button>
            )}
          </>
        )}
        {cut && !backwards && <p className="mt-3 text-xs text-fg/60">Khoảng ngày dài quá, tool chỉ tìm trong 3 năm kể từ ngày bắt đầu.</p>}
      </Panel>

      <div className="rounded-2xl border border-border bg-surface p-4 text-xs leading-relaxed text-fg/70 sm:p-5">
        <p>
          Hoàng đạo, hắc đạo, trực, Tam nương và Nguyệt kỵ là quy ước của lịch dân gian, được liệt kê để bạn tham khảo.
          Tool không khẳng định ngày nào mang lại may mắn; ngày thuận tiện cho cả nhà vẫn là ngày nên chọn.
        </p>
        <details className="mt-1">
          <summary className={`flex min-h-[40px] cursor-pointer items-center rounded-lg font-medium text-fg/80 hover:text-fg ${FOCUS}`}>Tool tính như thế nào?</summary>
          <ul className="list-disc space-y-1.5 pb-1 pl-4">
            <li><strong className="font-semibold text-fg">Hoàng đạo, hắc đạo</strong>: mỗi ngày ứng với một trong 12 vị thần theo tháng âm và chi của ngày. Thanh Long, Minh Đường, Kim Quỹ, Bảo Quang, Ngọc Đường, Tư Mệnh là hoàng đạo; sáu vị còn lại là hắc đạo.</li>
            <li><strong className="font-semibold text-fg">Tam nương</strong>: mùng 3, 7, 13, 18, 22, 27 âm. <strong className="font-semibold text-fg">Nguyệt kỵ</strong>: mùng 5, 14, 23 âm. Dân gian thường tránh làm việc lớn vào các ngày này.</li>
            <li><strong className="font-semibold text-fg">Trực</strong>: 12 trực (Kiến, Trừ, Mãn, Bình, Định, Chấp, Phá, Nguy, Thành, Thu, Khai, Bế) nối nhau theo chi của ngày, tính lại từ mỗi tiết khí đầu tháng. Sách lịch mỗi nơi ghi việc hợp, việc kỵ hơi khác nhau; tool chỉ dùng những điều được ghi phổ biến.</li>
            <li>Tool không xét tuổi của từng người, hướng xuất hành hay các sao, nên hãy xem thêm nếu gia đình bạn coi trọng những điều đó.</li>
          </ul>
        </details>
      </div>
    </>
  )
}
