'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { FIELD, FOCUS, Field, Panel, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { RULES, SELF_DEDUCTION, fromGross, fromNet, rulesOn, salaryText } from '@/lib/salary'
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

export default function SalaryPage() {
  const [mode, setMode] = useState<'gross' | 'net'>('gross')
  const [amountText, setAmountText] = useState('')
  const [dependents, setDependents] = useState(0)
  const [region, setRegion] = useState(0)
  const [from, setFrom] = useState(RULES[0].from)
  const [insuredText, setInsuredText] = useState('')
  const [bonusText, setBonusText] = useState('')

  // The prerendered page cannot know the visitor's date.
  useEffect(() => setFrom(rulesOn(localToday()).from), [])

  // A question carried over from the search box: ?gross=30000000 or ?net=25000000, with &npt=2.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const net = query.get('net')
    const amount = net ?? query.get('gross')
    if (!amount || !/^\d{6,11}$/.test(amount)) return
    setMode(net ? 'net' : 'gross')
    setAmountText(formatMoney(Number(amount)).replace('đ', ''))
    const npt = Number(query.get('npt'))
    if (Number.isInteger(npt) && npt > 0 && npt <= 20) setDependents(npt)
  }, [])

  const rules = RULES.find((r) => r.from === from) ?? RULES[0]
  const amount = read(amountText)
  const insured = read(insuredText)
  const bonus = mode === 'gross' ? read(bonusText) : undefined
  const input = { rules, region, dependents, insured: insured ?? null, bonus: bonus ?? 0 }
  const result = amount && insured !== null && bonus !== null ? (mode === 'gross' ? fromGross(amount, input) : fromNet(amount, input)) : null
  const plain = result && bonus ? fromGross(result.gross, { ...input, bonus: 0 }) : null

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
        </div>

        <div className="min-w-0 space-y-4">
          <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <p className="text-xs text-fg/70">{mode === 'gross' ? (bonus ? 'Thực nhận tháng này' : 'Lương net thực nhận') : 'Lương gross cần thoả thuận'}</p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-accent-soft">{result ? formatMoney(mode === 'gross' ? result.net : result.gross) : '—'}</p>
            {!result && <p className="mt-2 text-sm text-fg/70">Nhập mức lương để xem chi tiết.</p>}
            {plain && result && (
              <p className="mt-2 text-sm text-fg/70">
                Riêng khoản thưởng còn <span className="font-mono text-fg">{formatMoney(result.net - plain.net)}</span> sau thuế.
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
          </section>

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
        </div>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-fg/60">
        Áp dụng cho cá nhân cư trú, hợp đồng từ 3 tháng. Theo Luật Thuế TNCN 109/2025/QH15, Nghị quyết 110/2025/UBTVQH15, Nghị định 161/2026 (lương cơ sở {formatMoney(rules.base)}) và{' '}
        {rules.from >= '2027' ? 'Nghị định 399/2026' : 'Nghị định 293/2025'} (lương tối thiểu vùng). Chưa tính các khoản miễn thuế như tiền ăn ca. Kết quả để tham khảo, số quyết toán cả năm có thể khác. Mọi con số chỉ tính trên máy bạn, không lưu và không gửi đi.
      </p>
    </ToolShell>
  )
}
