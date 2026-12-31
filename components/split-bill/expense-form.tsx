'use client'
import { useRef, useState } from 'react'
import { Chip, FIELD, FOCUS, PRIMARY, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import {
  MAX_SHARE, applyExtras, extrasFormula, formatMoney, newId, parseMoney, parsePercent, splitByShares, splitEqually, splitExact,
  type Expense, type Extras, type Member,
} from '@/lib/split-bill'

type Mode = 'equal' | 'shares' | 'exact'
const MODES = [['equal', 'Chia đều'], ['shares', 'Theo phần'], ['exact', 'Số tiền riêng']] as const

/** A person's own amount as typed: "" = not fixed (undefined), "0" = pays nothing, null = unreadable. */
function readFixed(raw: string): number | null | undefined {
  const t = raw.trim()
  if (t === '') return undefined
  if (/^0+\s*đ?$/.test(t)) return 0
  return parseMoney(t)
}

/** "10%" is a percent, "50k" an amount, "" nothing; null = unreadable. */
function readDiscount(raw: string): { pct?: number; amount?: number } | null {
  const t = raw.trim()
  if (t === '') return {}
  if (t.endsWith('%')) {
    const pct = parsePercent(t)
    return pct === null ? null : { pct }
  }
  const amount = parseMoney(t)
  return amount === null ? null : { amount }
}

const pctText = (pct: number | undefined) => (pct ? String(pct).replace('.', ',') : '')

export function ExpenseForm({ members, expense, lastPayer, onSave, onDelete }: {
  members: Member[]
  expense?: Expense
  lastPayer?: string
  onSave: (e: Expense) => void
  onDelete?: () => void
}) {
  const old = expense?.extras
  // With fees, the box holds what was typed before them.
  const base = expense ? old?.subtotal ?? expense.amount : null
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(base === null ? '' : String(base))
  const [payerPick, setPayer] = useState(expense?.payerId ?? lastPayer)
  // Stores who is left OUT, so people added later are included by default.
  const [excluded, setExcluded] = useState<string[]>(expense ? members.filter((m) => !expense.sharedBy.includes(m.id)).map((m) => m.id) : [])
  const [mode, setMode] = useState<Mode>(expense?.shares ? 'shares' : expense?.exact ? 'exact' : 'equal')
  const [weights, setWeights] = useState<Record<string, number>>(expense?.shares ?? {})
  // Written so that it reads back as the very same đồng: "1.000.000", "500đ" (a bare 500 would mean 500 nghìn).
  const [fixedText, setFixedText] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(expense?.exact ?? {}).map(([id, v]) => [id, v === 0 ? '0' : v < 1000 ? `${v}đ` : v.toLocaleString('vi-VN')])))
  const [fees, setFees] = useState(old !== undefined)
  const [service, setService] = useState(pctText(old?.servicePct))
  const [vat, setVat] = useState(pctText(old?.vatPct))
  const [discount, setDiscount] = useState(old?.discountPct ? `${pctText(old.discountPct)}%` : old?.discountAmount ? formatMoney(old.discountAmount) : '')
  const titleRef = useRef<HTMLInputElement>(null)

  const payer = members.some((m) => m.id === payerPick) ? payerPick! : members[0].id
  const sharers = members.filter((m) => !excluded.includes(m.id))
  const sharedBy = sharers.map((m) => m.id)
  // An untouched stored amount is already exact đồng — don't re-read "500" as 500 nghìn.
  const subtotal = base !== null && amount === String(base) ? base : parseMoney(amount)
  const unreadable = amount.trim() !== '' && subtotal === null

  // Fees and discount → the amount that is really split.
  const servicePct = parsePercent(service)
  const vatPct = parsePercent(vat)
  const off = readDiscount(discount)
  const feesBad = fees && (servicePct === null || vatPct === null || off === null)
  let extras: Extras | undefined
  if (fees && subtotal !== null && servicePct !== null && vatPct !== null && off !== null) {
    const x: Extras = { subtotal }
    if (off.pct) x.discountPct = off.pct
    if (servicePct) x.servicePct = servicePct
    if (vatPct) x.vatPct = vatPct
    if (off.amount) x.discountAmount = off.amount
    if (Object.keys(x).length > 1) extras = x
  }
  const total = subtotal === null || feesBad ? null : extras ? applyExtras(extras) : subtotal

  // What each person owes for this expense, live.
  const weight = (id: string) => weights[id] ?? 1
  const fixed: Record<string, number> = {}
  let fixedBad = false
  if (mode === 'exact') {
    for (const id of sharedBy) {
      const v = readFixed(fixedText[id] ?? '')
      if (v === null) fixedBad = true
      else if (v !== undefined) fixed[id] = v
    }
  }
  const taken = Object.values(fixed).reduce((a, b) => a + b, 0)
  const parts = total === null || sharedBy.length === 0 || fixedBad ? null
    : mode === 'shares' ? splitByShares(total, sharedBy.map((id) => [id, weight(id)]))
    : mode === 'exact' ? splitExact(total, sharedBy, fixed)
    : splitEqually(total, sharedBy)
  const free = sharedBy.length - Object.keys(fixed).length
  const splitNote = mode === 'shares'
    ? `Tổng ${sharedBy.reduce((sum, id) => sum + weight(id), 0)} phần. Ai ăn uống nhiều hơn, hoặc đi hai người, thì thêm phần.`
    : fixedBad ? { error: 'Có số tiền chưa đọc được. Thử 150k hoặc 1tr2.' }
    : total === null ? 'Gõ số tiền riêng cho ai trả khác đi. Để trống thì chia đều phần còn lại.'
    : taken > total ? { error: `Số tiền riêng đang vượt tổng ${formatMoney(taken - total)}.` }
    : free === 0 ? (taken === total ? 'Vừa khớp tổng.' : { error: `Còn ${formatMoney(total - taken)} chưa ai trả. Để trống ô của một người để họ nhận phần còn lại.` })
    : taken === 0 ? 'Gõ số tiền riêng cho ai trả khác đi. Để trống thì chia đều phần còn lại.'
    : `Còn lại ${formatMoney(total - taken)}, chia đều cho ${free} người.`

  const ready = total !== null && parts !== null
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (total === null || parts === null) return
    const next: Expense = { id: expense?.id ?? newId(), title: title.trim().slice(0, 60), amount: total, payerId: payer, sharedBy }
    // Same parts for everyone is just an equal split.
    if (mode === 'shares' && sharedBy.some((id) => weight(id) !== 1)) next.shares = Object.fromEntries(sharedBy.map((id) => [id, weight(id)]))
    if (mode === 'exact' && Object.keys(fixed).length > 0) next.exact = fixed
    if (extras) next.extras = extras
    onSave(next)
    if (!expense) {
      setTitle('')
      setAmount('')
      setExcluded([])
      setPayer(payer)
      setMode('equal')
      setWeights({})
      setFixedText({})
      setFees(false)
      setService('')
      setVat('')
      setDiscount('')
      titleRef.current?.focus()
    }
  }

  const STEP = `flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg text-fg/80 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-30 ${FOCUS}`

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
        <input ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Khoản gì? VD: Lẩu" aria-label="Tên khoản chi" autoComplete="off" className={FIELD} />
        <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Số tiền, VD: 350k" aria-label="Số tiền" aria-invalid={unreadable} autoComplete="off" autoCapitalize="off" className={`font-mono ${FIELD}`} />
      </div>
      <p role="status" className={`-mt-1 min-h-[1rem] break-words text-xs ${unreadable || (subtotal !== null && total === null) ? 'text-red-500' : 'text-fg/60'}`}>
        {unreadable ? 'Chưa đọc được số tiền. Thử 350k, 1tr2 hoặc 120k+35k.'
          : subtotal === null ? 'Gõ tắt được: 350k, 1tr2, 120k+35k'
          : feesBad ? (off === null ? 'Giảm giá chưa đọc được. Gõ 10% hoặc 50k.' : 'Phần trăm từ 0 đến 100, VD: 5 hoặc 7,5.')
          : total === null ? 'Sau phí và giảm giá không còn số tiền để chia.'
          : (
            <>
              {extras ? <span className="font-mono">{extrasFormula(extras)} </span> : null}= <span className="font-mono font-semibold text-fg">{formatMoney(total)}</span>
              {mode === 'equal' && sharedBy.length > 0 && <>, mỗi người <span className="font-mono text-fg">{formatMoney(Math.ceil(total / sharedBy.length))}</span></>}
            </>
          )}
      </p>
      <div className="!mt-1">
        <button type="button" aria-expanded={fees} onClick={() => setFees((v) => !v)} className={`-ml-3 ${QUIET} text-accent-soft hover:text-accent-soft`}>
          {fees ? '− Bỏ phí và giảm giá' : '+ Phí phục vụ, VAT, giảm giá'}
        </button>
        {fees && (
          <div className="mt-1 grid grid-cols-3 gap-2">
            <label className="block min-w-0">
              <span className="mb-1.5 block truncate text-xs text-fg/70">Phục vụ %</span>
              <input value={service} onChange={(e) => setService(e.target.value)} inputMode="decimal" placeholder="5" aria-invalid={servicePct === null} autoComplete="off" className={`font-mono ${FIELD}`} />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block truncate text-xs text-fg/70">VAT %</span>
              <input value={vat} onChange={(e) => setVat(e.target.value)} inputMode="decimal" placeholder="8" aria-invalid={vatPct === null} autoComplete="off" className={`font-mono ${FIELD}`} />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block truncate text-xs text-fg/70">Giảm giá</span>
              <input value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="10%/50k" aria-invalid={off === null} autoComplete="off" autoCapitalize="off" className={`font-mono ${FIELD}`} />
            </label>
          </div>
        )}
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-xs text-fg/70">Ai trả?</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => <Chip key={m.id} on={m.id === payer} onClick={() => setPayer(m.id)}>{m.name}</Chip>)}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-xs text-fg/70">Chia cho ai? <span className="text-fg/60">Bấm để bỏ người không tham gia</span></legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <Chip key={m.id} on={!excluded.includes(m.id)} onClick={() => setExcluded((x) => (x.includes(m.id) ? x.filter((i) => i !== m.id) : [...x, m.id]))}>{m.name}</Chip>
          ))}
        </div>
        {sharedBy.length === 0 && <p role="alert" className="mt-2 text-xs text-red-500">Chọn ít nhất một người</p>}
      </fieldset>
      <div className="min-w-0">
        <Switch label="Cách chia" value={mode} options={MODES} onChange={setMode} />
        {mode !== 'equal' && sharers.length > 0 && (
          <>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-background">
              {sharers.map((m) => (
                <li key={m.id} className="flex items-center gap-2 py-1 pl-3.5 pr-3">
                  <span className="min-w-0 flex-1 truncate text-sm text-fg">{m.name}</span>
                  {mode === 'shares' ? (
                    <span className="flex shrink-0 items-center">
                      <button type="button" disabled={weight(m.id) <= 1} onClick={() => setWeights((w) => ({ ...w, [m.id]: weight(m.id) - 1 }))} aria-label={`Bớt một phần của ${m.name}`} className={STEP}>−</button>
                      <span className="w-7 text-center font-mono text-sm tabular-nums text-fg" aria-label={`${m.name}: ${weight(m.id)} phần`}>{weight(m.id)}</span>
                      <button type="button" disabled={weight(m.id) >= MAX_SHARE} onClick={() => setWeights((w) => ({ ...w, [m.id]: weight(m.id) + 1 }))} aria-label={`Thêm một phần cho ${m.name}`} className={STEP}>+</button>
                    </span>
                  ) : (
                    <input
                      value={fixedText[m.id] ?? ''}
                      onChange={(e) => setFixedText((t) => ({ ...t, [m.id]: e.target.value }))}
                      placeholder="chia đều"
                      aria-label={`Số tiền riêng của ${m.name}`}
                      aria-invalid={readFixed(fixedText[m.id] ?? '') === null}
                      autoComplete="off"
                      autoCapitalize="off"
                      className={`!min-h-[40px] !w-28 shrink-0 !px-2.5 font-mono ${FIELD}`}
                    />
                  )}
                  <span className="min-w-[5rem] shrink-0 whitespace-nowrap text-right font-mono text-xs tabular-nums text-fg">{parts ? formatMoney(parts[m.id]) : '—'}</span>
                </li>
              ))}
            </ul>
            {typeof splitNote === 'string'
              ? <p role="status" className="mt-2 text-xs leading-relaxed text-fg/60">{splitNote}</p>
              : <p role="alert" className="mt-2 text-xs leading-relaxed text-red-500">{splitNote.error}</p>}
          </>
        )}
      </div>
      <div className="flex gap-2">
        {onDelete && <button type="button" onClick={onDelete} className={`${SECONDARY} text-red-500 hover:text-red-500`}>Xoá</button>}
        <button type="submit" disabled={!ready} className={`flex-1 ${PRIMARY}`}>{expense ? 'Lưu' : 'Thêm khoản chi'}</button>
      </div>
    </form>
  )
}
