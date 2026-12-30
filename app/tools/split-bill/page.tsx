'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { AccountForm, TransferSheet } from '@/components/split-bill/sheets'
import { Chip, FIELD, FOCUS, PRIMARY, Panel, QUIET, SECONDARY, Sheet } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  MAX_EXPENSES, MAX_MEMBERS, billText, decodeBill, emptyBill, encodeBill, formatMoney, newId, parseMoney, sanitizeBill,
  settle, summarize, totalSpent, type Bill, type Expense, type Member, type Transfer,
} from '@/lib/split-bill'
import { bankName } from '@/lib/vietqr'

const LS_KEY = 'wv-split-bill'
const HASH = '#d='

interface Store { bills: Bill[]; currentId: string }

function loadStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') as { bills?: unknown; currentId?: unknown } | null
    const bills = (Array.isArray(raw?.bills) ? raw.bills : []).map(sanitizeBill).filter((b): b is Bill => b !== null)
    if (bills.length) {
      const currentId = bills.find((b) => b.id === raw?.currentId)?.id ?? bills[0].id
      return { bills, currentId }
    }
  } catch { /* unreadable — start fresh */ }
  const b = emptyBill()
  return { bills: [b], currentId: b.id }
}

const billName = (b: Bill) => b.title || 'Buổi chưa đặt tên'

export default function SplitBillPage() {
  // null until mounted: everything here lives in localStorage / the URL hash.
  const [store, setStore] = useState<Store | null>(null)
  const [shared, setShared] = useState<Bill | null>(null)
  const [badLink, setBadLink] = useState(false)

  useEffect(() => {
    const readHash = () => {
      if (!window.location.hash.startsWith(HASH)) { setShared(null); return }
      const b = decodeBill(window.location.hash.slice(HASH.length))
      setShared(b)
      setBadLink(b === null)
    }
    setStore(loadStore())
    readHash()
    window.addEventListener('hashchange', readHash)
    return () => window.removeEventListener('hashchange', readHash)
  }, [])

  useEffect(() => {
    if (!store) return
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)) } catch { /* storage full or blocked */ }
  }, [store])

  const bill = store?.bills.find((b) => b.id === store.currentId) ?? null

  const update = (change: (b: Bill) => Bill) =>
    setStore((s) => s && { ...s, bills: s.bills.map((b) => (b.id === s.currentId ? { ...change(b), updatedAt: Date.now() } : b)) })

  const addBill = (b: Bill) => setStore((s) => s && { bills: [b, ...s.bills], currentId: b.id })

  const deleteBill = () => {
    if (!bill || !window.confirm(`Xoá “${billName(bill)}”? Không thể hoàn tác.`)) return
    setStore((s) => {
      if (!s) return s
      const rest = s.bills.filter((b) => b.id !== s.currentId)
      const bills = rest.length ? rest : [emptyBill()]
      return { bills, currentId: bills[0].id }
    })
  }

  const leaveShared = () => {
    window.history.replaceState(null, '', window.location.pathname)
    setShared(null)
    setBadLink(false)
  }

  return (
    <ToolShell name="Chia Tiền" icon="💸" description="Ai trả ai bao nhiêu, kèm mã VietQR" wide>
      {!store || !bill ? (
        <div className="h-64 rounded-2xl border border-border bg-surface motion-safe:animate-pulse" aria-label="Đang tải" />
      ) : shared ? (
        <SharedView
          bill={shared}
          onSave={() => { addBill({ ...shared, id: newId(), updatedAt: Date.now() }); leaveShared() }}
          onClose={leaveShared}
        />
      ) : (
        <>
          {badLink && (
            <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 py-1.5 pl-4 pr-1.5 text-sm text-red-500">
              Link chia sẻ bị hỏng hoặc thiếu. Nhờ người gửi copy lại cả link.
              <button type="button" onClick={leaveShared} className={QUIET}>Đóng</button>
            </div>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              value={bill.title}
              onChange={(e) => update((b) => ({ ...b, title: e.target.value.slice(0, 60) }))}
              placeholder="Tên buổi, VD: Đà Lạt cuối tuần"
              aria-label="Tên buổi"
              className={`min-w-0 flex-1 basis-60 font-display font-semibold ${FIELD} bg-surface`}
            />
            {store.bills.length > 1 && (
              <select
                value={store.currentId}
                onChange={(e) => setStore({ ...store, currentId: e.target.value })}
                aria-label="Mở buổi khác"
                className={`!w-auto max-w-[11rem] flex-1 sm:flex-none ${FIELD} bg-surface`}
              >
                {store.bills.map((b) => <option key={b.id} value={b.id}>{billName(b)}</option>)}
              </select>
            )}
            <button type="button" onClick={() => addBill(emptyBill())} className={SECONDARY}>Buổi mới</button>
            {(store.bills.length > 1 || bill.members.length > 0) && <button type="button" onClick={deleteBill} className={QUIET}>Xoá buổi</button>}
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <div className="min-w-0 space-y-4">
              <Members key={`m-${bill.id}`} bill={bill} update={update} />
              <Expenses key={`e-${bill.id}`} bill={bill} update={update} />
            </div>
            <div className="min-w-0 lg:sticky lg:top-20"><Result key={`r-${bill.id}`} bill={bill} update={update} /></div>
          </div>
        </>
      )}
    </ToolShell>
  )
}

type Update = (change: (b: Bill) => Bill) => void

const setAccount = (update: Update, id: string, acc: { bin: string; account: string } | undefined) =>
  update((b) => ({ ...b, members: b.members.map((m) => (m.id === id ? { id: m.id, name: m.name, ...acc } : m)) }))

// ── People ───────────────────────────────────────────────────────

function Members({ bill, update }: { bill: Bill; update: Update }) {
  const [names, setNames] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const taken = new Set(bill.members.map((m) => m.name.toLowerCase()))
    const dup: string[] = []
    const fresh: Member[] = []
    for (const name of names.split(/[,;\n]/).map((s) => s.trim().slice(0, 40)).filter(Boolean)) {
      if (taken.has(name.toLowerCase())) { dup.push(name); continue }
      taken.add(name.toLowerCase())
      fresh.push({ id: newId(), name })
    }
    const room = MAX_MEMBERS - bill.members.length
    if (fresh.length) update((b) => ({ ...b, members: [...b.members, ...fresh.slice(0, room)] }))
    setNames('')
    setNote(fresh.length > room ? `Tối đa ${MAX_MEMBERS} người` : dup.length ? `Đã có ${dup.join(', ')} rồi, thêm họ hoặc biệt danh để phân biệt` : '')
    inputRef.current?.focus()
  }

  const member = bill.members.find((m) => m.id === editing)
  const uses = member
    ? bill.expenses.filter((e) => e.payerId === member.id || e.sharedBy.includes(member.id)).length +
      bill.paid.filter((t) => t.from === member.id || t.to === member.id).length
    : 0

  return (
    <Panel title="Ai tham gia" aside={bill.members.length > 0 && <span className="font-mono text-xs text-fg/60">{bill.members.length} người</span>}>
      <form onSubmit={add} className="flex gap-2">
        <input ref={inputRef} value={names} onChange={(e) => { setNames(e.target.value); setNote('') }} placeholder="An, Bình, Chi" aria-label="Thêm người, cách nhau bằng dấu phẩy" autoComplete="off" enterKeyHint="done" className={FIELD} />
        <button type="submit" disabled={!names.trim()} className={`shrink-0 ${PRIMARY}`}>Thêm</button>
      </form>
      {note && <p role="status" className="mt-2 text-xs text-fg/70">{note}</p>}
      {bill.members.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {bill.members.map((m) => (
            <li key={m.id} className="max-w-full">
              <button type="button" onClick={() => setEditing(m.id)} aria-label={`Sửa ${m.name}${m.bin ? '' : ', chưa có tài khoản'}`} className={`flex min-h-[40px] max-w-full items-center gap-2 rounded-full border border-border bg-background px-4 text-sm text-fg transition-colors hover:border-accent/50 ${FOCUS}`}>
                <span className="truncate">{m.name}</span>
                {m.bin && <span className="shrink-0 font-mono text-[11px] text-accent-soft">{bankName(m.bin)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {member && (
        <Sheet title={member.name} onClose={() => setEditing(null)}>
          <label className="mb-3 block">
            <span className="mb-1.5 block text-xs text-fg/70">Tên</span>
            <input
              defaultValue={member.name}
              onBlur={(e) => {
                const name = e.target.value.trim().slice(0, 40)
                if (name) update((b) => ({ ...b, members: b.members.map((m) => (m.id === member.id ? { ...m, name } : m)) }))
              }}
              className={FIELD}
            />
          </label>
          <AccountForm member={member} onSave={(acc) => { setAccount(update, member.id, acc); setEditing(null) }} />
          <div className="mt-4 border-t border-border pt-3">
            {uses > 0 ? (
              <p className="text-xs leading-relaxed text-fg/60">Không xoá được vì {member.name} đang nằm trong {uses} khoản. Sửa các khoản đó trước.</p>
            ) : (
              <button type="button" onClick={() => { setEditing(null); update((b) => ({ ...b, members: b.members.filter((m) => m.id !== member.id) })) }} className={`${QUIET} -ml-3 text-red-500 hover:text-red-500`}>
                Xoá {member.name} khỏi buổi này
              </button>
            )}
          </div>
        </Sheet>
      )}
    </Panel>
  )
}

// ── Expenses ─────────────────────────────────────────────────────

function Expenses({ bill, update }: { bill: Bill; update: Update }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [deleted, setDeleted] = useState<{ expense: Expense; index: number } | null>(null)
  const name = (id: string) => bill.members.find((m) => m.id === id)?.name ?? '?'

  useEffect(() => {
    if (!deleted) return
    const t = setTimeout(() => setDeleted(null), 8000)
    return () => clearTimeout(t)
  }, [deleted])

  if (bill.members.length < 2) {
    return (
      <Panel title="Khoản chi">
        <p className="text-sm leading-relaxed text-fg/70">Thêm ít nhất 2 người ở trên, rồi ghi từng khoản ai đã trả.</p>
      </Panel>
    )
  }

  const save = (e: Expense) => {
    update((b) => ({ ...b, expenses: b.expenses.some((x) => x.id === e.id) ? b.expenses.map((x) => (x.id === e.id ? e : x)) : [...b.expenses, e] }))
    setEditing(null)
  }
  const remove = (id: string) => {
    const index = bill.expenses.findIndex((e) => e.id === id)
    if (index < 0) return
    setDeleted({ expense: bill.expenses[index], index })
    setEditing(null)
    update((b) => ({ ...b, expenses: b.expenses.filter((e) => e.id !== id) }))
  }
  const undo = () => {
    if (!deleted) return
    update((b) => ({ ...b, expenses: [...b.expenses.slice(0, deleted.index), deleted.expense, ...b.expenses.slice(deleted.index)] }))
    setDeleted(null)
  }

  return (
    <Panel title="Khoản chi" aside={bill.expenses.length > 0 && <span className="font-mono text-xs text-fg/60">{formatMoney(totalSpent(bill))}</span>}>
      {bill.expenses.length < MAX_EXPENSES && <ExpenseForm members={bill.members} lastPayer={bill.expenses[bill.expenses.length - 1]?.payerId} onSave={save} />}
      {deleted && (
        <p role="status" className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-background py-1 pl-4 pr-1 text-sm text-fg/80">
          <span className="min-w-0 truncate">Đã xoá {deleted.expense.title || 'khoản chi'}</span>
          <button type="button" onClick={undo} className={`${QUIET} text-accent-soft`}>Hoàn tác</button>
        </p>
      )}
      {bill.expenses.length > 0 && (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {bill.expenses.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setEditing(e.id)} className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-overlay/[0.04] ${FOCUS}`}>
                <ExpenseText expense={e} payer={name(e.payerId)} sharers={e.sharedBy.length === bill.members.length ? 'cả nhóm' : e.sharedBy.map(name).join(', ')} />
              </button>
              {editing === e.id && (
                <Sheet title="Sửa khoản chi" onClose={() => setEditing(null)}>
                  <ExpenseForm members={bill.members} expense={e} onSave={save} onDelete={() => remove(e.id)} />
                </Sheet>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function ExpenseText({ expense, payer, sharers }: { expense: Expense; payer: string; sharers: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">{expense.title || 'Khoản chi'}</span>
        <span className="mt-0.5 line-clamp-2 text-xs text-fg/60">{payer} trả, chia cho {sharers}</span>
      </span>
      <span className="shrink-0 font-mono text-sm tabular-nums text-fg">{formatMoney(expense.amount)}</span>
    </>
  )
}

function ExpenseForm({ members, expense, lastPayer, onSave, onDelete }: {
  members: Member[]
  expense?: Expense
  lastPayer?: string
  onSave: (e: Expense) => void
  onDelete?: () => void
}) {
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [payerPick, setPayer] = useState(expense?.payerId ?? lastPayer)
  // Stores who is left OUT, so people added later are included by default.
  const [excluded, setExcluded] = useState<string[]>(expense ? members.filter((m) => !expense.sharedBy.includes(m.id)).map((m) => m.id) : [])
  const titleRef = useRef<HTMLInputElement>(null)

  const payer = members.some((m) => m.id === payerPick) ? payerPick! : members[0].id
  const sharedBy = members.filter((m) => !excluded.includes(m.id)).map((m) => m.id)
  // An untouched stored amount is already exact đồng — don't re-read "500" as 500 nghìn.
  const value = expense && amount === String(expense.amount) ? expense.amount : parseMoney(amount)
  const unreadable = amount.trim() !== '' && value === null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (value === null || sharedBy.length === 0) return
    onSave({ id: expense?.id ?? newId(), title: title.trim().slice(0, 60), amount: value, payerId: payer, sharedBy })
    if (!expense) {
      setTitle('')
      setAmount('')
      setExcluded([])
      setPayer(payer)
      titleRef.current?.focus()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
        <input ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Khoản gì? VD: Lẩu" aria-label="Tên khoản chi" autoComplete="off" className={FIELD} />
        <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Số tiền, VD: 350k" aria-label="Số tiền" aria-invalid={unreadable} autoComplete="off" autoCapitalize="off" className={`font-mono ${FIELD}`} />
      </div>
      <p role="status" className={`-mt-1 min-h-[1rem] text-xs ${unreadable ? 'text-red-500' : 'text-fg/60'}`}>
        {unreadable ? 'Chưa đọc được số tiền. Thử 350k, 1tr2 hoặc 120k+35k.'
          : value === null ? 'Gõ tắt được: 350k, 1tr2, 120k+35k'
          : sharedBy.length > 0 ? <>= <span className="font-mono text-fg">{formatMoney(value)}</span>, mỗi người <span className="font-mono text-fg">{formatMoney(Math.ceil(value / sharedBy.length))}</span></> : ''}
      </p>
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
      <div className="flex gap-2">
        {onDelete && <button type="button" onClick={onDelete} className={`${SECONDARY} text-red-500 hover:text-red-500`}>Xoá</button>}
        <button type="submit" disabled={value === null || sharedBy.length === 0} className={`flex-1 ${PRIMARY}`}>{expense ? 'Lưu' : 'Thêm khoản chi'}</button>
      </div>
    </form>
  )
}

// ── Result ───────────────────────────────────────────────────────

function Result({ bill, update }: { bill: Bill; update?: Update }) {
  const [open, setOpen] = useState<{ from: string; to: string } | null>(null)
  const text = useCopyToClipboard()
  const link = useCopyToClipboard()
  const rows = useMemo(() => summarize(bill), [bill])
  const transfers = useMemo(() => settle(rows), [rows])
  const member = (id: string) => bill.members.find((m) => m.id === id)!

  if (bill.expenses.length === 0) {
    return (
      <Panel title="Ai trả ai">
        <p className="text-sm leading-relaxed text-fg/70">Kết quả hiện ở đây khi có khoản chi đầu tiên: gom nợ còn ít lượt chuyển nhất, mỗi lượt có mã VietQR để quét.</p>
      </Panel>
    )
  }

  const pay = (t: Transfer) => { setOpen(null); update?.((b) => ({ ...b, paid: [...b.paid, t] })) }
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${HASH}${encodeBill(bill)}`
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: `Chia tiền ${bill.title}`.trim(), text: billText(bill), url }) } catch { /* cancelled */ }
      return
    }
    void link.copy(url)
  }
  const active = open && transfers.find((t) => t.from === open.from && t.to === open.to)

  return (
    <Panel title="Ai trả ai" aside={transfers.length > 0 && <span className="font-mono text-xs text-fg/60">{transfers.length} lượt chuyển</span>}>
      {transfers.length === 0 ? (
        <p role="status" className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm font-medium text-accent-soft">Xong rồi, không ai nợ ai.</p>
      ) : (
        <ul className="space-y-2">
          {transfers.map((t) => (
            <li key={`${t.from}-${t.to}`}>
              <button type="button" onClick={() => setOpen({ from: t.from, to: t.to })} className={`flex w-full items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-3 text-left transition-colors hover:border-accent/50 ${FOCUS}`}>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm text-fg">{member(t.from).name} <span className="text-fg/60">trả</span> {member(t.to).name}</span>
                  <span className="mt-0.5 block font-mono text-base font-semibold tabular-nums text-accent-soft">{formatMoney(t.amount)}</span>
                </span>
                <span className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-xs font-medium text-accent-soft">{member(t.to).bin ? 'Mã QR' : update ? 'Tạo QR' : 'Chi tiết'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {bill.paid.length > 0 && (
        <ul aria-label="Đã trả" className="mt-3 space-y-0.5">
          {bill.paid.map((t, i) => (
            <li key={i} className="flex min-h-[40px] items-center justify-between gap-2 text-xs text-fg/60">
              <span className="min-w-0">✓ {member(t.from).name} đã trả {member(t.to).name} <span className="font-mono">{formatMoney(t.amount)}</span></span>
              {update && <button type="button" onClick={() => update((b) => ({ ...b, paid: b.paid.filter((_, k) => k !== i) }))} className={QUIET}>Bỏ</button>}
            </li>
          ))}
        </ul>
      )}

      <details className="group mt-3 border-t border-border pt-1">
        <summary className={`flex min-h-[44px] cursor-pointer list-none items-center justify-between rounded-lg text-sm text-fg/80 hover:text-fg [&::-webkit-details-marker]:hidden ${FOCUS}`}>
          Chi tiết từng người
          <span aria-hidden className="text-xs text-fg/60 transition-transform group-open:rotate-180 motion-reduce:transition-none">▼</span>
        </summary>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-fg/60">
              <th scope="col" className="py-1.5 text-left font-normal">Người</th>
              <th scope="col" className="py-1.5 text-right font-normal">Đã chi</th>
              <th scope="col" className="py-1.5 text-right font-normal">Phần mình</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border text-fg">
                <th scope="row" className="max-w-[8rem] truncate py-2 pr-2 text-left font-normal">{member(r.id).name}</th>
                <td className="py-2 text-right font-mono tabular-nums">{formatMoney(r.spent)}</td>
                <td className="py-2 text-right font-mono tabular-nums">{formatMoney(r.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      {update && (
        <div className="mt-3 border-t border-border pt-4">
          <div className="flex gap-2">
            <button type="button" onClick={share} className={`flex-1 ${PRIMARY}`}>{link.copied ? '✓ Đã copy link' : 'Gửi cho nhóm'}</button>
            <button type="button" onClick={() => text.copy(billText(bill))} className={`flex-1 ${SECONDARY}`}>{text.copied ? '✓ Đã copy' : 'Copy chữ'}</button>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-fg/60">Link chứa toàn bộ buổi này, gồm cả số tài khoản đã nhập. Ai có link đều xem được.</p>
        </div>
      )}

      {active && (
        <TransferSheet
          transfer={active}
          from={member(active.from)}
          to={member(active.to)}
          title={bill.title || 'chia tien'}
          readOnly={!update}
          onAccount={(acc) => update && setAccount(update, active.to, acc)}
          onPaid={() => pay(active)}
          onClose={() => setOpen(null)}
        />
      )}
    </Panel>
  )
}

// ── Opened from a shared link ────────────────────────────────────

function SharedView({ bill, onSave, onClose }: { bill: Bill; onSave: () => void; onClose: () => void }) {
  const name = (id: string) => bill.members.find((m) => m.id === id)?.name ?? '?'
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h2 className="break-words font-display text-2xl font-bold tracking-tight text-fg">{billName(bill)}</h2>
        <p className="mt-1 text-sm text-fg/70">
          Tổng <span className="font-mono text-fg">{formatMoney(totalSpent(bill))}</span> cho {bill.members.length} người. Đây là bản được chia sẻ, chỉ xem.
        </p>
      </div>
      <Result bill={bill} />
      {bill.expenses.length > 0 && (
        <Panel title="Khoản chi">
          <ul className="-mt-2 divide-y divide-border">
            {bill.expenses.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-3">
                <ExpenseText expense={e} payer={name(e.payerId)} sharers={e.sharedBy.length === bill.members.length ? 'cả nhóm' : e.sharedBy.map(name).join(', ')} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onSave} className={`flex-1 ${PRIMARY}`}>Lưu vào máy tôi để sửa</button>
        <button type="button" onClick={onClose} className={SECONDARY}>Về buổi của tôi</button>
      </div>
    </div>
  )
}
