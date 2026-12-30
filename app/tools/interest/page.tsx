'use client'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chip, FIELD, Field, Panel, QUIET, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { LOAN_METHODS, MAX_MONTHS, loan, loanTable, monthsText, readAmount, readRate, savings, type LoanMethod } from '@/lib/interest'
import { formatMoney } from '@/lib/split-bill'

const MODES = [['loan', 'Vay trả góp'], ['savings', 'Gửi tiết kiệm']] as const
type Mode = (typeof MODES)[number][0]
const LOAN_TERMS = [12, 24, 36, 60, 120, 180, 240]
const SAVING_TERMS = [1, 3, 6, 12, 24, 36]
const EVERY: [value: number, label: string][] = [[0, 'Lĩnh lãi một lần cuối kỳ'], [1, 'Nhập gốc mỗi tháng'], [3, 'Nhập gốc mỗi 3 tháng'], [6, 'Nhập gốc mỗi 6 tháng'], [12, 'Nhập gốc mỗi 12 tháng']]
const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const WARN = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'
const percent = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`

function MoneyHint({ value, example }: { value: number | null | undefined; example: string }) {
  if (value === undefined) return null
  if (value === null) return <span role="alert" className={ERROR}>Chưa đọc được số tiền. Ví dụ: {example}</span>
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

/** Month chips plus a box for any other number of months. */
function Term({ label, value, choices, onChange }: { label: string; value: number; choices: number[]; onChange: (months: number) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-xs text-fg/70">{label}: <span className="font-medium text-fg">{monthsText(value)}</span></p>
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
        {choices.map((m) => <Chip key={m} on={value === m} onClick={() => onChange(m)}>{m < 12 || m % 12 ? `${m} tháng` : `${m / 12} năm`}</Chip>)}
        <label className="flex items-center gap-2 text-xs text-fg/70">
          <input
            type="number" min={1} max={MAX_MONTHS} inputMode="numeric" placeholder="Khác"
            value={choices.includes(value) ? '' : value}
            onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (n >= 1 && n <= MAX_MONTHS) onChange(n) }}
            aria-label={`${label}, tính bằng tháng`}
            className="h-10 w-20 rounded-full border border-border bg-background px-3 font-mono text-sm text-fg outline-none placeholder:text-fg/45 focus:border-accent"
          />
          tháng
        </label>
      </div>
    </div>
  )
}

function RateField({ label, text, onChange, rate, placeholder }: { label: string; text: string; onChange: (t: string) => void; rate: number | null; placeholder: string }) {
  return (
    <Field label={label} hint={text.trim() && rate === null ? <span role="alert" className={ERROR}>Lãi suất là một số từ 0 đến 100, ví dụ 7,5</span> : undefined}>
      <input value={text} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder={placeholder} autoComplete="off" className={`${FIELD} font-mono`} />
    </Field>
  )
}

function LoanSide() {
  const [amountText, setAmountText] = useState('')
  const [rateText, setRateText] = useState('')
  const [months, setMonths] = useState(60)
  const [method, setMethod] = useState<LoanMethod>('annuity')
  const [intro, setIntro] = useState(false)
  const [introMonths, setIntroMonths] = useState(12)
  const [laterText, setLaterText] = useState('')
  const [all, setAll] = useState(false)
  const { copied, copy } = useCopyToClipboard()

  // A question carried over from the search box: ?vay=500000000&lai=10&thang=60
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const [vay, lai, thang] = [query.get('vay') ?? '', query.get('lai') ?? '', Number(query.get('thang'))]
    if (/^\d{4,12}$/.test(vay)) setAmountText(Number(vay).toLocaleString('vi-VN'))
    if (readRate(lai) !== null) setRateText(lai.replace('.', ','))
    if (Number.isInteger(thang) && thang >= 1 && thang <= MAX_MONTHS) setMonths(thang)
  }, [])

  const amount = amountText.trim() ? readAmount(amountText) : undefined
  const rate = readRate(rateText)
  const later = readRate(laterText)
  const staged = intro && introMonths < months
  const ready = !!amount && rate !== null && (!staged || later !== null)
  const result = useMemo(
    () => (ready && amount ? loan({ principal: amount, months, rate: rate ?? 0, method, introMonths: staged ? introMonths : 0, laterRate: later ?? 0 }) : null),
    [ready, amount, months, rate, method, staged, introMonths, later],
  )
  const about = LOAN_METHODS.find(([id]) => id === method)
  const first = result?.rows[0]
  const last = result?.rows[result.rows.length - 1]
  const after = staged && result ? result.rows[introMonths] : null
  const shown = result ? (all ? result.rows : result.rows.slice(0, 12)) : []

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <section className="min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <Field label="Số tiền vay" hint={<MoneyHint value={amount} example="500tr, 1 tỷ 2, 350.000.000" />}>
          <input value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="500tr" autoComplete="off" className={`${FIELD} font-mono`} />
        </Field>
        <RateField label={staged ? `Lãi suất ${introMonths} tháng đầu, %/năm` : 'Lãi suất, %/năm'} text={rateText} onChange={setRateText} rate={rate} placeholder="9,5" />
        <Term label="Thời gian vay" value={months} choices={LOAN_TERMS} onChange={setMonths} />
        <div>
          <p className="mb-1.5 text-xs text-fg/70">Cách trả</p>
          <div role="group" aria-label="Cách trả" className="flex flex-wrap gap-2">
            {LOAN_METHODS.map(([id, label]) => <Chip key={id} on={method === id} onClick={() => setMethod(id)}>{label}</Chip>)}
          </div>
          {about && <p className="mt-2 text-xs text-fg/60">{about[2]}.</p>}
        </div>
        <div className="space-y-3 border-t border-border pt-4">
          <Chip on={intro} onClick={() => setIntro(!intro)}>{intro ? '✓ ' : ''}Lãi ưu đãi thời gian đầu, sau đó thả nổi</Chip>
          {intro && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ưu đãi trong">
                <select value={introMonths} onChange={(e) => setIntroMonths(Number(e.target.value))} className={FIELD}>
                  {[3, 6, 12, 18, 24, 36, 60].map((m) => <option key={m} value={m}>{m} tháng đầu</option>)}
                </select>
              </Field>
              <RateField label="Sau đó, %/năm" text={laterText} onChange={setLaterText} rate={later} placeholder="11,5" />
              {introMonths >= months && <p className={`col-span-2 text-xs ${WARN}`}>Thời gian ưu đãi dài hơn cả khoản vay nên chỉ có một mức lãi.</p>}
            </div>
          )}
        </div>
      </section>

      <div className="min-w-0 space-y-4">
        <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <p className="text-xs text-fg/70">{method === 'annuity' && !after ? 'Mỗi tháng trả' : 'Tháng đầu trả'}</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-accent-soft">{first ? formatMoney(first.payment) : '—'}</p>
          {!result && <p className="mt-2 text-sm text-fg/70">Nhập số tiền vay và lãi suất để xem mỗi tháng phải trả bao nhiêu.</p>}
          {result && first && last && (
            <>
              {after && <p className="mt-2 text-sm text-fg/80">Hết ưu đãi, từ tháng {introMonths + 1}: <span className="font-mono font-semibold text-fg">{formatMoney(after.payment)}</span>{after.payment > first.payment && <span className={WARN}> (thêm {formatMoney(after.payment - first.payment)} mỗi tháng)</span>}</p>}
              {method !== 'annuity' && <p className="mt-2 text-sm text-fg/70">Tháng cuối trả <span className="font-mono text-fg">{formatMoney(last.payment)}</span>.</p>}
              <dl className="mt-4 divide-y divide-border border-t border-border">
                <Row label="Tiền gốc" value={formatMoney(result.totalPaid - result.totalInterest)} />
                <Row label={<>Tổng tiền lãi <span className="text-xs text-fg/60">(bằng {percent((result.totalInterest / (result.totalPaid - result.totalInterest)) * 100)} tiền gốc)</span></>} value={formatMoney(result.totalInterest)} />
                <Row label={`Tổng phải trả sau ${monthsText(months)}`} value={formatMoney(result.totalPaid)} strong />
              </dl>
              {method === 'flat' && (rate ?? 0) > 0 && (
                <p className={`mt-3 text-sm ${WARN}`}>⚠ Lãi phẳng {percent(rate ?? 0)}/năm thực ra đắt ngang lãi {percent(result.realRate)}/năm tính trên dư nợ giảm dần, vì gốc trả dần mà lãi vẫn tính trên số vay ban đầu.</p>
              )}
            </>
          )}
        </section>

        {result && (
          <Panel title="Lịch trả từng tháng" aside={<button type="button" onClick={() => copy(loanTable(result.rows))} className={`${QUIET} border border-border`}>{copied ? '✓ Đã copy' : 'Copy sang Excel'}</button>}>
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11px] tabular-nums sm:text-xs">
                <thead>
                  <tr className="text-right font-sans text-fg/60">
                    <th scope="col" className="w-7 px-0.5 py-2 sm:px-1 text-left font-normal">Th.</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Trả</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Gốc</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Lãi</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Còn nợ</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.month} className={`border-t border-border text-right text-fg/80 ${staged && r.month === introMonths + 1 ? 'bg-accent/10' : ''}`}>
                      <td className="px-0.5 py-1.5 sm:px-1 text-left text-fg/60">{r.month}</td>
                      <td className="px-0.5 py-1.5 sm:px-1 text-fg">{r.payment.toLocaleString('vi-VN')}</td>
                      <td className="px-0.5 py-1.5 sm:px-1">{r.principal.toLocaleString('vi-VN')}</td>
                      <td className="px-0.5 py-1.5 sm:px-1">{r.interest.toLocaleString('vi-VN')}</td>
                      <td className="px-0.5 py-1.5 sm:px-1">
                        {/* On a phone the balance is said in millions, or five columns of money do not fit. */}
                        <span className="sm:hidden">{r.balance >= 1e6 ? `${(r.balance / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr` : r.balance.toLocaleString('vi-VN')}</span>
                        <span className="hidden sm:inline">{r.balance.toLocaleString('vi-VN')}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.rows.length > 12 && (
              <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={`mt-2 w-full rounded-lg border border-border text-xs text-fg/80 hover:text-fg ${QUIET}`}>
                {all ? 'Thu gọn, chỉ xem 12 tháng đầu' : `Xem đủ ${result.rows.length} tháng`}
              </button>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}

function SavingsSide() {
  const [amountText, setAmountText] = useState('')
  const [monthlyText, setMonthlyText] = useState('')
  const [rateText, setRateText] = useState('')
  const [months, setMonths] = useState(12)
  const [every, setEvery] = useState(0)

  const amount = amountText.trim() ? readAmount(amountText) : undefined
  const monthly = monthlyText.trim() ? readAmount(monthlyText) : undefined
  const rate = readRate(rateText)
  const ready = (!!amount || (amount === undefined && !!monthly)) && monthly !== null && rate !== null
  const result = useMemo(
    () => (ready ? savings({ principal: amount ?? monthly ?? 0, monthly: monthly ?? 0, rate: rate ?? 0, months, every }) : null),
    [ready, amount, monthly, rate, months, every],
  )
  // Milestones: every month of a short term, every year of a long one, and always the last month.
  const marks = result ? result.rows.filter((r) => months <= 12 || r.month % 12 === 0 || r.month === months) : []

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <section className="min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <Field label="Số tiền gửi ban đầu" hint={<MoneyHint value={amount} example="200tr, 1 tỷ, 50.000.000" />}>
          <input value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="200tr" autoComplete="off" className={`${FIELD} font-mono`} />
        </Field>
        <Field label="Gửi thêm mỗi tháng (không bắt buộc)" hint={<MoneyHint value={monthly} example="5tr, 2tr5" />}>
          <input value={monthlyText} onChange={(e) => setMonthlyText(e.target.value)} placeholder="5tr" autoComplete="off" className={`${FIELD} font-mono`} />
        </Field>
        <RateField label="Lãi suất, %/năm" text={rateText} onChange={setRateText} rate={rate} placeholder="5,5" />
        <Term label="Thời gian gửi" value={months} choices={SAVING_TERMS} onChange={setMonths} />
        <Field label="Tiền lãi" hint={every > 0 ? 'Lãi được cộng vào gốc rồi sinh lãi tiếp, như khi tái tục sổ tiết kiệm.' : 'Lãi không sinh thêm lãi trong suốt kỳ gửi.'}>
          <select value={every} onChange={(e) => setEvery(Number(e.target.value))} className={FIELD}>
            {EVERY.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </section>

      <div className="min-w-0 space-y-4">
        <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <p className="text-xs text-fg/70">Sau {monthsText(months)} nhận về</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-accent-soft">{result ? formatMoney(result.final) : '—'}</p>
          {!result && <p className="mt-2 text-sm text-fg/70">Nhập số tiền gửi và lãi suất để xem lãi được bao nhiêu.</p>}
          {result && (
            <dl className="mt-4 divide-y divide-border border-t border-border">
              <Row label="Tiền đã gửi vào" value={formatMoney(result.deposited)} />
              <Row label={<>Tiền lãi <span className="text-xs text-fg/60">(bằng {percent((result.interest / result.deposited) * 100)} tiền gửi)</span></>} value={formatMoney(result.interest)} />
              <Row label="Tổng nhận về" value={formatMoney(result.final)} strong />
            </dl>
          )}
        </section>

        {result && marks.length > 1 && (
          <Panel title={months <= 12 ? 'Từng tháng' : 'Từng năm'}>
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11px] tabular-nums sm:text-xs">
                <thead>
                  <tr className="text-right font-sans text-fg/60">
                    <th scope="col" className="px-0.5 py-2 sm:px-1 text-left font-normal">Sau</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Đã gửi</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Lãi</th>
                    <th scope="col" className="px-0.5 py-2 sm:px-1 font-normal">Có trong sổ</th>
                  </tr>
                </thead>
                <tbody>
                  {marks.map((r) => (
                    <tr key={r.month} className="border-t border-border text-right text-fg/80">
                      <td className="px-0.5 py-1.5 sm:px-1 text-left font-sans text-fg/60">{monthsText(r.month)}</td>
                      <td className="px-0.5 py-1.5 sm:px-1">{r.deposited.toLocaleString('vi-VN')}</td>
                      <td className="px-0.5 py-1.5 sm:px-1">{r.interest.toLocaleString('vi-VN')}</td>
                      <td className="px-0.5 py-1.5 sm:px-1 text-fg">{r.balance.toLocaleString('vi-VN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
    </div>
  )
}

export default function InterestPage() {
  const [mode, setMode] = useState<Mode>('loan')
  return (
    <ToolShell name="Lãi Suất" icon="🏦" description="Vay trả góp mỗi tháng bao nhiêu, gửi tiết kiệm lãi bao nhiêu">
      <div className="space-y-4">
        <div className="md:max-w-md"><Switch label="Tính gì" value={mode} options={MODES} onChange={setMode} /></div>
        {/* Both stay mounted so switching back and forth keeps what was typed. */}
        <div className={mode === 'loan' ? '' : 'hidden'}><LoanSide /></div>
        <div className={mode === 'savings' ? '' : 'hidden'}><SavingsSide /></div>
        <p className="text-xs text-fg/60">Con số để ước lượng. Ngân hàng tính lãi theo số ngày thực tế và có thể thêm phí, nên số chính thức lệch đôi chút.</p>
      </div>
    </ToolShell>
  )
}
