'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { Chip, FIELD, FOCUS, Field, Panel, SECONDARY, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { RULES, SELF_DEDUCTION, fromGross, fromNet, rulesOn, salaryText, type Salary } from '@/lib/salary'
import {
  HOURS_PER_DAY, compare, comparisonSentence, deltaText, parsePercent, percentText, raiseSentence, raised, rates,
  readSalaryLink, salaryQuery, solve, summaryText, yearPlan, type WorkDays,
} from '@/lib/salary-plan'
import { formatMoney, parseMoney } from '@/lib/split-bill'
import { localToday } from '@/lib/timeline-storage'

const REGIONS = ['I', 'II', 'III', 'IV']
const STEP = `h-11 w-11 shrink-0 rounded-xl border border-border bg-background text-lg text-fg/80 transition-colors hover:border-accent/50 disabled:opacity-40 ${FOCUS}`
const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'

const read = (text: string) => (text.trim() ? parseMoney(salaryText(text)) : undefined)

function Hint({ value }: { value: number | null | undefined }) {
  if (value === undefined) return null
  if (value === null) return <span role="alert" className={ERROR}>Chưa đọc được số tiền. Ví dụ: 30tr, 22tr5, 18.500.000</span>
  return <span className="font-mono text-accent-soft">{formatMoney(value)}</span>
}

function Row({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${strong ? 'font-semibold text-fg' : 'text-fg/80'}`}>
      <dt className="min-w-0 text-sm">{label}</dt>
      <dd className="shrink-0 font-mono text-sm tabular-nums">{value}</dd>
    </div>
  )
}

const minus = (n: number) => (n > 0 ? `−${formatMoney(n)}` : formatMoney(0))
/** A number for a money field: "30.000.000". */
const plain = (n: number) => formatMoney(n).replace('đ', '')

const RAISES = [5, 10, 15, 20]

/** A section that stays shut until asked for, so the main answer keeps the page to itself. */
function Fold({ title, note, open, onToggle, children }: { title: string; note: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface">
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle} className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-left sm:px-5 ${FOCUS}`}>
          <span className="min-w-0">
            <span className="block font-display text-base font-semibold text-fg">{title}</span>
            <span className="block text-xs font-normal text-fg/60">{note}</span>
          </span>
          <span aria-hidden className={`shrink-0 text-fg/60 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
        </button>
      </h2>
      {open && <div className="border-t border-border p-4 sm:p-5">{children}</div>}
    </section>
  )
}

/** One of the two amounts being compared. */
function Side({ title, salary, mode, strong }: { title: string; salary: Salary; mode: 'gross' | 'net'; strong?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border p-3 ${strong ? 'border-accent/50 bg-accent/[0.06]' : 'border-border bg-background'}`}>
      <p className="truncate text-xs text-fg/70">{title}</p>
      <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-accent-soft">{formatMoney(mode === 'gross' ? salary.net : salary.gross)}</p>
      <dl className="mt-1.5 divide-y divide-border border-t border-border">
        {([['Gross', formatMoney(salary.gross)], ['Bảo hiểm', minus(salary.insurance)], ['Thuế', minus(salary.tax)], ['Net', formatMoney(salary.net)]] as const).map(([label, value]) => (
          <div key={label} className={`flex items-baseline justify-between gap-2 py-1.5 ${label === 'Net' ? 'font-semibold text-fg' : 'text-fg/80'}`}>
            <dt className="whitespace-nowrap text-xs">{label}</dt>
            <dd className="min-w-0 truncate font-mono text-sm tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export default function SalaryPage() {
  const [mode, setMode] = useState<'gross' | 'net'>('gross')
  const [amountText, setAmountText] = useState('')
  const [dependents, setDependents] = useState(0)
  const [region, setRegion] = useState(0)
  const [from, setFrom] = useState(RULES[0].from)
  const [insuredText, setInsuredText] = useState('')
  const [bonusText, setBonusText] = useState('')
  // Planning: a second amount (typed, or the first one raised by a percent), the year, day and hour rates.
  const [versusText, setVersusText] = useState('')
  const [raise, setRaise] = useState<number | null>(null)
  const [raiseText, setRaiseText] = useState('')
  const [yearBonusText, setYearBonusText] = useState('')
  const [days, setDays] = useState<WorkDays>(22)
  const [open, setOpen] = useState({ versus: false, year: false, rates: false })
  const summaryCopy = useCopyToClipboard()
  const linkCopy = useCopyToClipboard()

  // The prerendered page cannot know the visitor's date.
  useEffect(() => setFrom(rulesOn(localToday()).from), [])

  // A question carried over from the search box (?gross=30000000 or ?net=25000000, with &npt=2), or a shared link.
  useEffect(() => {
    const link = readSalaryLink(window.location.search)
    if (!link) return
    setMode(link.direction)
    setAmountText(plain(link.amount))
    setDependents(link.dependents)
    setRegion(link.region)
    if (link.rulesFrom) setFrom(link.rulesFrom)
    if (link.insured) setInsuredText(plain(link.insured))
    if (link.bonus) setBonusText(plain(link.bonus))
    if (link.versus) setVersusText(plain(link.versus))
    if (link.raise !== null) {
      setRaise(link.raise)
      if (!RAISES.includes(link.raise)) setRaiseText(String(link.raise).replace('.', ','))
    }
    if (link.yearBonus) setYearBonusText(plain(link.yearBonus))
    setDays(link.days)
    setOpen({ versus: link.versus !== null || link.raise !== null, year: link.yearBonus !== null, rates: link.days !== 22 })
  }, [])

  const rules = RULES.find((r) => r.from === from) ?? RULES[0]
  const amount = read(amountText)
  const insured = read(insuredText)
  const bonus = mode === 'gross' ? read(bonusText) : undefined
  const input = { rules, region, dependents, insured: insured ?? null, bonus: bonus ?? 0 }
  const result = amount && insured !== null && bonus !== null ? (mode === 'gross' ? fromGross(amount, input) : fromNet(amount, input)) : null
  const ordinary = result && bonus ? fromGross(result.gross, { ...input, bonus: 0 }) : null

  // The second amount follows the first one while a raise is picked; typing in its field takes over.
  const versusShown = raise !== null && amount ? plain(raised(amount, raise)) : versusText
  const versus = read(versusShown)
  const month = ordinary ?? result
  const comparison = month && versus ? compare(month, solve(mode, versus, { ...input, bonus: 0 })) : null
  const versusLabel = raise !== null ? `Tăng ${percentText(raise)}` : 'Mức so sánh'
  const yearBonus = read(yearBonusText)
  const year = result && yearBonus !== null ? yearPlan(result.gross, input, yearBonus ?? bonus ?? 0) : null
  const perDay = month ? rates(month, days) : null
  const query = amount && result ? salaryQuery({
    direction: mode, amount, dependents, region, rulesFrom: from, insured: insured ?? null, bonus: bonus ?? null,
    versus: raise === null ? versus ?? null : null, raise: comparison ? raise : null, yearBonus: yearBonus ?? null, days,
  }) : null
  const toggle = (key: keyof typeof open) => setOpen((o) => ({ ...o, [key]: !o[key] }))
  const pickRaise = (percent: number | null, text = '') => { setRaise(percent); setRaiseText(text) }

  return (
    <ToolShell name="Tính Lương" icon="💰" description="Gross ↔ Net, bảo hiểm, thuế TNCN và thưởng">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Switch label="Chiều tính" value={mode} options={[['gross', 'Gross → Net'], ['net', 'Net → Gross']]} onChange={setMode} />
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <Field label={mode === 'gross' ? 'Lương gross một tháng' : 'Lương net muốn nhận một tháng'} hint={<Hint value={amount} />}>
              <input value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="30tr" autoComplete="off" className={`${FIELD} font-mono`} />
            </Field>

            <div>
              <p id="dep" className="mb-1.5 text-xs text-fg/70">Số người phụ thuộc</p>
              <div className="flex items-center gap-2" role="group" aria-labelledby="dep">
                <button type="button" aria-label="Bớt một người" disabled={dependents === 0} onClick={() => setDependents(dependents - 1)} className={STEP}>−</button>
                <output className="w-10 text-center font-mono text-lg text-fg">{dependents}</output>
                <button type="button" aria-label="Thêm một người" disabled={dependents === 20} onClick={() => setDependents(dependents + 1)} className={STEP}>+</button>
              </div>
            </div>

            {mode === 'gross' && (
              <Field label="Thưởng trong tháng, ví dụ thưởng Tết (không bắt buộc)" hint={<Hint value={bonus} />}>
                <input value={bonusText} onChange={(e) => setBonusText(e.target.value)} autoComplete="off" className={`${FIELD} font-mono`} />
              </Field>
            )}

            <Field label="Mức lương đóng bảo hiểm (bỏ trống nếu đóng trên toàn bộ lương)" hint={<Hint value={insured} />}>
              <input value={insuredText} onChange={(e) => setInsuredText(e.target.value)} autoComplete="off" className={`${FIELD} font-mono`} />
            </Field>

            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
              <Field label="Nơi làm việc">
                <select value={region} onChange={(e) => setRegion(Number(e.target.value))} className={FIELD}>
                  {REGIONS.map((r, i) => <option key={r} value={i}>Vùng {r}</option>)}
                </select>
              </Field>
              <Field label="Thời điểm">
                <select value={from} onChange={(e) => setFrom(e.target.value)} className={FIELD}>
                  {[...RULES].reverse().map((r) => <option key={r.from} value={r.from}>{r.label}</option>)}
                </select>
              </Field>
            </div>
          </section>

          <Fold title="So sánh, tăng lương" note="Hai mức lương cạnh nhau, hoặc tăng theo phần trăm" open={open.versus} onToggle={() => toggle('versus')}>
            <div className="space-y-4">
              <Field label={mode === 'gross' ? 'So với lương gross' : 'So với lương net'} hint={<Hint value={versus} />}>
                <input value={versusShown} onChange={(e) => { setVersusText(e.target.value); pickRaise(null) }} placeholder="Ví dụ offer mới: 35tr" autoComplete="off" className={`${FIELD} font-mono`} />
              </Field>
              <div>
                <p id="raise" className="mb-1.5 text-xs text-fg/70">Hoặc tăng từ mức đang nhập</p>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby="raise">
                  {RAISES.map((p) => <Chip key={p} on={raise === p} onClick={() => pickRaise(raise === p ? null : p)}>+{p}%</Chip>)}
                  <span className="flex items-center gap-1.5">
                    <input
                      value={raiseText}
                      onChange={(e) => pickRaise(parsePercent(e.target.value), e.target.value)}
                      inputMode="decimal"
                      placeholder="Khác"
                      aria-label="Tăng bao nhiêu phần trăm"
                      autoComplete="off"
                      className={`${FIELD} !w-24 font-mono`}
                    />
                    <span className="text-sm text-fg/70">%</span>
                  </span>
                </div>
                {raiseText.trim() !== '' && raise === null && <p role="alert" className={`mt-1.5 text-xs ${ERROR}`}>Nhập phần trăm từ 0,1 đến 500. Ví dụ: 7,5</p>}
                {raise !== null && !amount && <p className="mt-1.5 text-xs text-fg/60">Nhập mức lương ở trên trước.</p>}
              </div>
            </div>
          </Fold>
        </div>

        <div className="min-w-0 space-y-4">
          <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <p className="text-xs text-fg/70">{mode === 'gross' ? (bonus ? 'Thực nhận tháng này' : 'Lương net thực nhận') : 'Lương gross cần thoả thuận'}</p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-accent-soft">{result ? formatMoney(mode === 'gross' ? result.net : result.gross) : '—'}</p>
            {!result && <p className="mt-2 text-sm text-fg/70">Nhập mức lương để xem chi tiết.</p>}
            {ordinary && result && (
              <p className="mt-2 text-sm text-fg/70">
                Riêng khoản thưởng còn <span className="font-mono text-fg">{formatMoney(result.net - ordinary.net)}</span> sau thuế.
              </p>
            )}
            {result && result.gross < rules.minWage[region] && (
              <p className={`mt-2 text-sm ${ERROR}`}>Thấp hơn lương tối thiểu vùng {REGIONS[region]}: {formatMoney(rules.minWage[region])}.</p>
            )}
            {result && (
              <dl className="mt-4 divide-y divide-border border-t border-border">
                <Row label="Lương gross" value={formatMoney(result.gross)} />
                {result.bonus > 0 && <Row label="Thưởng" value={formatMoney(result.bonus)} />}
                <Row label="BHXH 8%" value={minus(result.social)} />
                <Row label="BHYT 1,5%" value={minus(result.health)} />
                <Row label="BHTN 1%" value={minus(result.unemployment)} />
                <Row label="Thuế thu nhập cá nhân" value={minus(result.tax)} />
                <Row label="Thực nhận" value={formatMoney(result.net)} strong />
              </dl>
            )}
            {result && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => summaryCopy.copy(summaryText({ direction: mode, result, input, versus: comparison ? { comparison, raise } : undefined }))}
                  className={`${SECONDARY} !px-2`}
                >
                  {summaryCopy.copied ? '✓ Đã copy' : 'Copy tóm tắt'}
                </button>
                <button
                  type="button"
                  disabled={!query}
                  onClick={() => query && linkCopy.copy(`${window.location.origin}${window.location.pathname}?${query}`)}
                  className={`${SECONDARY} !px-2`}
                >
                  {linkCopy.copied ? '✓ Đã copy' : 'Copy link'}
                </button>
              </div>
            )}
          </section>

          {comparison && (
            <Panel title="So sánh">
              <div className="grid gap-3 min-[460px]:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                <Side title={mode === 'gross' ? 'Mức đang tính' : 'Net đang tính'} salary={comparison.a} mode={mode} />
                <Side title={versusLabel} salary={comparison.b} mode={mode} strong />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-fg">{comparisonSentence(mode, comparison, versusLabel)}</p>
              {raise !== null && <p className="mt-1.5 text-sm leading-relaxed text-fg/80">{raiseSentence(mode, raise, comparison)}</p>}
              <p className="mt-1.5 text-xs leading-relaxed text-fg/60">
                Mỗi tháng thuế {deltaText(comparison.tax)}, bảo hiểm {deltaText(comparison.insurance)}, công ty chi {deltaText(comparison.employerCost)}. Cả năm là 12 tháng lương{bonus ? ', không tính khoản thưởng' : ''}.
              </p>
            </Panel>
          )}

          {result && (
            <Panel title="Thuế tính thế nào">
              <dl className="divide-y divide-border">
                <Row label="Thu nhập sau bảo hiểm" value={formatMoney(result.gross + result.bonus - result.insurance)} />
                <Row label="Giảm trừ bản thân" value={minus(SELF_DEDUCTION)} />
                {dependents > 0 && <Row label={`Giảm trừ ${dependents} người phụ thuộc`} value={minus(result.deductions - SELF_DEDUCTION)} />}
                <Row label="Thu nhập tính thuế" value={formatMoney(result.taxable)} strong />
                {result.steps.map((s) => <Row key={s.rate} label={<span className="font-mono text-xs">{formatMoney(Math.round(s.amount))} × {Math.round(s.rate * 100)}%</span>} value={formatMoney(Math.round(s.tax))} />)}
              </dl>
              {result.tax === 0 && <p className="mt-2 text-sm text-fg/70">Chưa tới mức phải đóng thuế.</p>}
            </Panel>
          )}

          {result && (
            <Panel title="Công ty phải chi">
              <dl className="divide-y divide-border">
                <Row label="Bảo hiểm phần công ty 21,5%" value={formatMoney(result.employerInsurance)} />
                <Row label="Kinh phí công đoàn 2%" value={formatMoney(result.union)} />
                <Row label="Tổng chi phí" value={formatMoney(result.employerCost)} strong />
              </dl>
            </Panel>
          )}

          {result && month && (
            <Fold title="Cả năm" note="12 tháng lương và tháng 13, thưởng Tết" open={open.year} onToggle={() => toggle('year')}>
              <Field
                label="Tháng 13 / thưởng Tết (không bắt buộc)"
                hint={yearBonus === undefined && bonus ? <>Đang lấy khoản thưởng đã nhập ở trên: <span className="font-mono text-accent-soft">{formatMoney(bonus)}</span></> : <Hint value={yearBonus} />}
              >
                <input value={yearBonusText} onChange={(e) => setYearBonusText(e.target.value)} placeholder="Ví dụ: 30tr" autoComplete="off" className={`${FIELD} font-mono`} />
              </Field>
              {year && (
                <dl className="mt-3 divide-y divide-border border-t border-border">
                  <Row label={year.bonusMonth ? '11 tháng thường, mỗi tháng' : '12 tháng, mỗi tháng'} value={formatMoney(year.month.net)} />
                  {year.bonusMonth && <Row label="Tháng có thưởng" value={formatMoney(year.bonusMonth.net)} />}
                  {year.bonusMonth && <Row label="Riêng thưởng sau thuế" value={formatMoney(year.bonusNet)} />}
                  <Row label="Thực nhận cả năm" value={formatMoney(year.net)} strong />
                  <Row label={year.bonusMonth ? 'Tổng gross và thưởng' : 'Tổng gross'} value={formatMoney(year.gross)} />
                  <Row label="Bảo hiểm cả năm" value={minus(year.insurance)} />
                  <Row label="Thuế TNCN cả năm" value={minus(year.tax)} />
                  <Row label="Công ty chi cả năm" value={formatMoney(year.employerCost)} />
                </dl>
              )}
              <p className="mt-3 text-xs leading-relaxed text-fg/60">
                {year?.bonusMonth ? 'Thưởng trả cùng lương của một tháng và chịu thuế trong tháng đó. ' : ''}Tính theo từng tháng như trên, chưa phải quyết toán thuế cuối năm.
              </p>
            </Fold>
          )}

          {perDay && (
            <Fold title="Theo ngày, theo giờ" note="Để báo giá khi làm tự do" open={open.rates} onToggle={() => toggle('rates')}>
              <Switch label="Số ngày công một tháng" value={String(days)} options={[['22', '22 ngày công'], ['26', '26 ngày công']]} onChange={(v) => setDays(v === '26' ? 26 : 22)} />
              <dl className="mt-3 divide-y divide-border border-t border-border">
                <Row label="Gross một ngày" value={formatMoney(perDay.grossDay)} />
                <Row label="Net một ngày" value={formatMoney(perDay.netDay)} strong />
                <Row label="Gross một giờ" value={formatMoney(perDay.grossHour)} />
                <Row label="Net một giờ" value={formatMoney(perDay.netHour)} strong />
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-fg/60">
                Lương một tháng{bonus ? ' (không tính thưởng)' : ''} chia cho {perDay.days} ngày công, mỗi ngày {HOURS_PER_DAY} giờ, tức {perDay.hours} giờ. Làm tròn tới đồng.
              </p>
            </Fold>
          )}
        </div>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-fg/60">
        Áp dụng cho cá nhân cư trú, hợp đồng từ 3 tháng. Theo Luật Thuế TNCN 109/2025/QH15, Nghị quyết 110/2025/UBTVQH15, Nghị định 161/2026 (lương cơ sở {formatMoney(rules.base)}) và{' '}
        {rules.from >= '2027' ? 'Nghị định 399/2026' : 'Nghị định 293/2025'} (lương tối thiểu vùng). Chưa tính các khoản miễn thuế như tiền ăn ca. Kết quả để tham khảo, số quyết toán cả năm có thể khác. Mọi con số chỉ tính trên máy bạn, không lưu và không gửi đi.
      </p>
    </ToolShell>
  )
}
