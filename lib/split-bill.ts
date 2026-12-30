// Chia Tiền — pure model: who paid, who owes, and the fewest transfers that settle it.
// Money is always whole đồng (integers), so nothing is ever lost to rounding.
import { bankName, isValidAccount } from '@/lib/vietqr'

export interface Member {
  id: string
  name: string
  /** Optional receiving account, used for the VietQR code. */
  bin?: string
  account?: string
}

export interface Expense {
  id: string
  title: string
  amount: number
  payerId: string
  /** Members sharing this expense (never empty). */
  sharedBy: string[]
  /** Chia theo phần: 1–99 parts for every sharer. Absent (and no `exact`) = equal shares. */
  shares?: Record<string, number>
  /** Số tiền riêng: fixed đồng for some sharers; the others split what is left equally. */
  exact?: Record<string, number>
  /** How `amount` was worked out from the typed subtotal (service charge, VAT, discount). */
  extras?: Extras
}

/** Fees and discounts on top of a typed subtotal. Percents have at most 2 decimals. */
export interface Extras {
  subtotal: number
  /** Discount in percent, taken off the subtotal first. */
  discountPct?: number
  /** Service charge in percent, on the discounted subtotal. */
  servicePct?: number
  /** VAT in percent, on subtotal + service charge. */
  vatPct?: number
  /** Discount in đồng (voucher, deposit), taken off at the very end. */
  discountAmount?: number
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

export interface Bill {
  id: string
  title: string
  updatedAt: number
  members: Member[]
  expenses: Expense[]
  /** Transfers already made — they count towards the balances. */
  paid: Transfer[]
}

export const MAX_MEMBERS = 30
export const MAX_EXPENSES = 200
export const MAX_AMOUNT = 9_999_999_999
export const MAX_SHARE = 99

export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function emptyBill(title = ''): Bill {
  return { id: newId(), title, updatedAt: Date.now(), members: [], expenses: [], paid: [] }
}

// ── Money ────────────────────────────────────────────────────────

export function formatMoney(n: number): string {
  return `${n.toLocaleString('vi-VN')}đ`
}

function parseTerm(raw: string): number | null {
  const m = raw.match(/^(\d[\d.,]*)(k|ng|n|tr|m|củ|đ|d)?(\d{1,3})?$/)
  if (!m) return null
  const [, num, unit, tail] = m
  if (tail !== undefined && unit !== 'tr' && unit !== 'm' && unit !== 'củ') return null
  if (unit && unit !== 'đ' && unit !== 'd') {
    const factor = unit === 'tr' || unit === 'm' || unit === 'củ' ? 1_000_000 : 1_000
    const parts = num.split(/[.,]/)
    if (parts.length > 2) return null
    // "1tr2" → 1.2 million, "1tr25" → 1.25 million
    if (tail !== undefined && parts.length > 1) return null
    const value = Number(parts.join('.')) + (tail !== undefined ? Number(`0.${tail}`) : 0)
    return Number.isFinite(value) ? Math.round(value * factor) : null
  }
  const plain = Number(num.replace(/[.,]/g, ''))
  if (!Number.isFinite(plain)) return null
  // Nobody splits 150 đồng: a bare number under 1.000 means thousands.
  return !unit && !/[.,]/.test(num) && plain < 1000 ? plain * 1000 : plain
}

/** "150k", "1tr2", "1.250.000", "150" (= 150k), "120k+35k" → whole đồng; null when unreadable or zero. */
export function parseMoney(input: string): number | null {
  const terms = input.toLowerCase().normalize('NFC').replace(/\s+/g, '').split('+')
  let total = 0
  for (const t of terms) {
    const v = parseTerm(t)
    if (v === null) return null
    total += v
  }
  return total > 0 && total <= MAX_AMOUNT ? total : null
}

// ── Balances ─────────────────────────────────────────────────────

/** Equal shares in whole đồng; the leftover đồng go one each to the first people listed. */
export function splitEqually(amount: number, people: string[]): Record<string, number> {
  const base = Math.floor(amount / people.length)
  const extra = amount - base * people.length
  return Object.fromEntries(people.map((id, i) => [id, base + (i < extra ? 1 : 0)]))
}

/**
 * Chia theo phần: each person pays in proportion to their parts (whole numbers, 0 = pays nothing).
 * Same rule as splitEqually for what cannot be divided: the leftover đồng go one each to the
 * first people listed who have a part. Null when nobody has a part.
 */
export function splitByShares(amount: number, shares: [string, number][]): Record<string, number> | null {
  if (shares.some(([, w]) => !Number.isInteger(w) || w < 0)) return null
  const total = shares.reduce((sum, [, w]) => sum + w, 0)
  if (total <= 0) return null
  // (a − a mod b) / b is an exact integer division; amount × weight stays far below 2^53.
  const rows = shares.map(([id, w]): [string, number] => [id, (amount * w - ((amount * w) % total)) / total])
  let left = amount - rows.reduce((sum, [, v]) => sum + v, 0)
  shares.forEach(([, w], i) => {
    if (left > 0 && w > 0) { rows[i][1] += 1; left -= 1 }
  })
  return Object.fromEntries(rows)
}

/**
 * Số tiền riêng: the people in `exact` pay exactly that; everyone else splits the rest equally.
 * Null when the fixed amounts exceed the expense, or when everyone is fixed and they don't add up to it.
 */
export function splitExact(amount: number, people: string[], exact: Record<string, number>): Record<string, number> | null {
  const has = (id: string) => Object.prototype.hasOwnProperty.call(exact, id)
  const fixed = people.filter(has)
  if (fixed.some((id) => !Number.isInteger(exact[id]) || exact[id] < 0)) return null
  const taken = fixed.reduce((sum, id) => sum + exact[id], 0)
  const rest = people.filter((id) => !has(id))
  if (taken > amount || (rest.length === 0 && taken !== amount)) return null
  const shared = rest.length ? splitEqually(amount - taken, rest) : {}
  return Object.fromEntries(people.map((id) => [id, has(id) ? exact[id] : shared[id]]))
}

/** What each sharer owes for one expense — always adds up to its amount, to the đồng. */
export function expenseParts(e: Pick<Expense, 'amount' | 'sharedBy' | 'shares' | 'exact'>, people: string[] = e.sharedBy): Record<string, number> {
  const { shares, exact } = e
  const uneven = shares ? splitByShares(e.amount, people.map((id) => [id, shares[id] ?? 0])) : exact ? splitExact(e.amount, people, exact) : null
  return uneven ?? splitEqually(e.amount, people)
}

const TEN_K = 10_000
/** Percent → hundredths of a percent, so 7.5% is the whole number 750. */
const basisPoints = (pct: number | undefined) => Math.round((pct ?? 0) * 100)

/**
 * Subtotal − discount %, + service %, + VAT % (each on top of the previous), − discount in đồng.
 * Worked out exactly and rounded to whole đồng once, at the end. Null when the result is not a payable amount.
 */
export function applyExtras(x: Extras): number | null {
  const big = (n: number) => BigInt(n)
  const num = big(x.subtotal) * big(TEN_K - basisPoints(x.discountPct)) * big(TEN_K + basisPoints(x.servicePct)) * big(TEN_K + basisPoints(x.vatPct))
  const den = big(TEN_K) * big(TEN_K) * big(TEN_K)
  const rounded = Number((num * big(2) + den) / (den * big(2)))
  const total = rounded - (x.discountAmount ?? 0)
  return total > 0 && total <= MAX_AMOUNT ? total : null
}

const formatPct = (pct: number) => `${String(Math.round(pct * 100) / 100).replace('.', ',')}%`

/** "450.000 + 5% phục vụ + 8% VAT" — the steps, in the order they are applied (no result). */
export function extrasFormula(x: Extras): string {
  return [
    x.subtotal.toLocaleString('vi-VN'),
    x.discountPct ? `− ${formatPct(x.discountPct)}` : '',
    x.servicePct ? `+ ${formatPct(x.servicePct)} phục vụ` : '',
    x.vatPct ? `+ ${formatPct(x.vatPct)} VAT` : '',
    x.discountAmount ? `− ${x.discountAmount.toLocaleString('vi-VN')}` : '',
  ].filter(Boolean).join(' ')
}

/** "5", "7,5", "8%" → 5, 7.5, 8. Empty = 0; null when it is not a percent between 0 and 100 (2 decimals at most). */
export function parsePercent(input: string): number | null {
  const t = input.trim().replace(/%$/, '').trim().replace(',', '.')
  if (t === '') return 0
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null
  const v = Number(t)
  return v <= 100 ? v : null
}

export interface MemberSummary {
  id: string
  /** Paid for expenses. */
  spent: number
  /** Own share of expenses. */
  share: number
  /** Still to receive (> 0) or to pay (< 0), after transfers already made. */
  balance: number
}

export function summarize(bill: Bill): MemberSummary[] {
  const rows = new Map(bill.members.map((m) => [m.id, { id: m.id, spent: 0, share: 0, balance: 0 }]))
  for (const e of bill.expenses) {
    const payer = rows.get(e.payerId)
    const sharedBy = e.sharedBy.filter((id) => rows.has(id))
    if (!payer || sharedBy.length === 0) continue
    payer.spent += e.amount
    payer.balance += e.amount
    for (const [id, part] of Object.entries(expenseParts(e, sharedBy))) {
      const row = rows.get(id)!
      row.share += part
      row.balance -= part
    }
  }
  for (const t of bill.paid) {
    const from = rows.get(t.from)
    const to = rows.get(t.to)
    if (!from || !to) continue
    from.balance += t.amount
    to.balance -= t.amount
  }
  return Array.from(rows.values())
}

export function totalSpent(bill: Bill): number {
  return bill.expenses.reduce((sum, e) => sum + e.amount, 0)
}

type Entry = { id: string; balance: number }

/** Biggest debtor pays biggest creditor, repeatedly: at most (people − 1) transfers. */
function settleGroup(entries: Entry[]): Transfer[] {
  const owes = entries.filter((e) => e.balance < 0).map((e) => ({ id: e.id, left: -e.balance }))
  const gets = entries.filter((e) => e.balance > 0).map((e) => ({ id: e.id, left: e.balance }))
  const out: Transfer[] = []
  while (owes.length && gets.length) {
    owes.sort((a, b) => b.left - a.left)
    gets.sort((a, b) => b.left - a.left)
    const amount = Math.min(owes[0].left, gets[0].left)
    out.push({ from: owes[0].id, to: gets[0].id, amount })
    owes[0].left -= amount
    gets[0].left -= amount
    if (owes[0].left === 0) owes.shift()
    if (gets[0].left === 0) gets.shift()
  }
  return out
}

/** Above this many people with an open balance the exact search gets slow — go greedy. */
const EXACT_LIMIT = 14

/**
 * The fewest transfers that settle everyone. A group whose balances cancel out
 * needs (size − 1) transfers, so the best plan splits people into as many such
 * groups as possible (found exactly with a bitmask DP).
 */
export function settle(balances: Entry[]): Transfer[] {
  const open = balances.filter((b) => b.balance !== 0).map(({ id, balance }) => ({ id, balance }))
  const n = open.length
  if (n === 0) return []
  if (n > EXACT_LIMIT) return settleGroup(open)

  const size = 1 << n
  const sum = new Float64Array(size)
  // best[mask] = most zero-sum groups that can be closed while adding the people in mask one by one
  const best = new Int8Array(size)
  const from = new Int8Array(size).fill(-1)
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask)
    sum[mask] = sum[mask & (mask - 1)] + open[low].balance
    let top = -1
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue
      const v = best[mask ^ (1 << i)]
      if (v > top) { top = v; from[mask] = i }
    }
    best[mask] = top + (sum[mask] === 0 ? 1 : 0)
  }

  // Walk back: every time the remaining mask sums to zero, a group has closed.
  const out: Transfer[] = []
  let group: Entry[] = []
  let mask = size - 1
  while (mask) {
    group.push(open[from[mask]])
    mask ^= 1 << from[mask]
    if (sum[mask] === 0) {
      out.push(...settleGroup(group))
      group = []
    }
  }
  return out
}

// ── Validation & sharing ─────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const amountOk = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_AMOUNT

/** Parts are kept only when every sharer has a whole number of them, 1–99. */
function cleanShares(raw: unknown, sharedBy: string[]): Record<string, number> | undefined {
  if (!isObj(raw)) return undefined
  const out: Record<string, number> = {}
  for (const id of sharedBy) {
    const w = raw[id]
    if (typeof w !== 'number' || !Number.isInteger(w) || w < 1 || w > MAX_SHARE) return undefined
    out[id] = w
  }
  return out
}

/** Fixed amounts are kept only when they fit inside the expense. */
function cleanExact(raw: unknown, sharedBy: string[], amount: number): Record<string, number> | undefined {
  if (!isObj(raw)) return undefined
  const out: Record<string, number> = {}
  for (const id of sharedBy) {
    const v = raw[id]
    if (v === undefined) continue
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return undefined
    out[id] = v
  }
  return Object.keys(out).length > 0 && splitExact(amount, sharedBy, out) ? out : undefined
}

/** Fees are kept only when they really produce the stored amount. */
function cleanExtras(raw: unknown, amount: number): Extras | undefined {
  if (!isObj(raw) || !amountOk(raw.subtotal)) return undefined
  const out: Extras = { subtotal: raw.subtotal }
  for (const key of ['discountPct', 'servicePct', 'vatPct'] as const) {
    const v = raw[key]
    if (v === undefined || v === 0) continue
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) return undefined
    out[key] = basisPoints(v) / 100
  }
  if (raw.discountAmount !== undefined && raw.discountAmount !== 0) {
    if (!amountOk(raw.discountAmount)) return undefined
    out.discountAmount = raw.discountAmount
  }
  return Object.keys(out).length > 1 && applyExtras(out) === amount ? out : undefined
}

/** Rebuild a bill from anything stored or received, dropping whatever isn't valid. */
export function sanitizeBill(raw: unknown): Bill | null {
  if (!isObj(raw)) return null
  const members: Member[] = []
  for (const m of Array.isArray(raw.members) ? raw.members.slice(0, MAX_MEMBERS) : []) {
    if (!isObj(m) || typeof m.id !== 'string' || !m.id || members.some((x) => x.id === m.id)) continue
    const name = text(m.name, 40)
    if (!name) continue
    const bin = typeof m.bin === 'string' && bankName(m.bin) ? m.bin : undefined
    const account = typeof m.account === 'string' && isValidAccount(m.account) ? m.account : undefined
    members.push(bin && account ? { id: m.id, name, bin, account } : { id: m.id, name })
  }
  const known = new Set(members.map((m) => m.id))
  const expenses: Expense[] = []
  for (const e of Array.isArray(raw.expenses) ? raw.expenses.slice(0, MAX_EXPENSES) : []) {
    if (!isObj(e) || !amountOk(e.amount) || typeof e.payerId !== 'string' || !known.has(e.payerId)) continue
    const sharedBy = Array.isArray(e.sharedBy)
      ? Array.from(new Set(e.sharedBy.filter((id): id is string => typeof id === 'string' && known.has(id))))
      : []
    if (sharedBy.length === 0) continue
    const expense: Expense = { id: typeof e.id === 'string' && e.id ? e.id : newId(), title: text(e.title, 60), amount: e.amount, payerId: e.payerId, sharedBy }
    // Bills saved or shared before uneven splits existed have none of these: they stay equal splits.
    const shares = cleanShares(e.shares, sharedBy)
    const exact = shares ? undefined : cleanExact(e.exact, sharedBy, e.amount)
    const extras = cleanExtras(e.extras, e.amount)
    if (shares) expense.shares = shares
    if (exact) expense.exact = exact
    if (extras) expense.extras = extras
    expenses.push(expense)
  }
  const paid: Transfer[] = []
  for (const t of Array.isArray(raw.paid) ? raw.paid.slice(0, MAX_EXPENSES) : []) {
    if (!isObj(t) || !amountOk(t.amount) || typeof t.from !== 'string' || typeof t.to !== 'string') continue
    if (t.from !== t.to && known.has(t.from) && known.has(t.to)) paid.push({ from: t.from, to: t.to, amount: t.amount })
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    title: text(raw.title, 60),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    members, expenses, paid,
  }
}

/** The whole bill as URL-safe text. It goes after "#", which browsers never send to the server. */
export function encodeBill(bill: Bill): string {
  const at = new Map(bill.members.map((m, i) => [m.id, i]))
  // Format 1 is what every link so far uses. Format 2 adds two slots per expense (uneven split, fees) and is
  // only written when a bill needs them, so an app that has not updated yet refuses the link instead of
  // showing an equal split that is wrong.
  const rich = bill.expenses.some((e) => e.shares || e.exact || e.extras)
  const compact = [
    rich ? 2 : 1,
    bill.title,
    bill.members.map((m) => (m.bin && m.account ? [m.name, m.bin, m.account] : [m.name])),
    bill.expenses.map((e) => {
      const everyone = e.sharedBy.length === bill.members.length
      const row: unknown[] = [e.title, e.amount, at.get(e.payerId), everyone ? 0 : e.sharedBy.map((id) => at.get(id))]
      if (!rich) return row
      // Parts are listed in the order the sharers are read back: all members, or the list just written.
      const order = everyone ? bill.members.map((m) => m.id) : e.sharedBy
      const { shares, exact, extras: x } = e
      row.push(shares ? ['s', ...order.map((id) => shares[id])] : exact ? ['x', ...Object.keys(exact).map((id) => [at.get(id), exact[id]])] : 0)
      if (x) row.push([x.subtotal, x.discountPct ?? 0, x.servicePct ?? 0, x.vatPct ?? 0, x.discountAmount ?? 0])
      return row
    }),
    bill.paid.map((t) => [at.get(t.from), at.get(t.to), t.amount]),
  ]
  const bytes = new TextEncoder().encode(JSON.stringify(compact))
  let bin = ''
  bytes.forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeBill(code: string): Bill | null {
  try {
    if (code.length > 60_000) return null
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
    const data: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
    if (!Array.isArray(data) || (data[0] !== 1 && data[0] !== 2)) return null
    const list = (v: unknown): unknown[][] => (Array.isArray(v) ? v.filter((x): x is unknown[] => Array.isArray(x)) : [])
    const members = list(data[2])
    const bill = sanitizeBill({
      title: data[1],
      members: members.map((m, i) => ({ id: `m${i}`, name: m[0], bin: m[1], account: m[2] })),
      expenses: list(data[3]).map((e) => {
        const sharedBy = e[3] === 0 ? members.map((_, i) => `m${i}`) : Array.isArray(e[3]) ? e[3].map((i) => `m${i}`) : []
        const split: unknown[] = Array.isArray(e[4]) ? e[4] : []
        const x: unknown[] | null = Array.isArray(e[5]) ? e[5] : null
        return {
          title: e[0],
          amount: e[1],
          payerId: `m${e[2]}`,
          sharedBy,
          shares: split[0] === 's' ? Object.fromEntries(sharedBy.map((id, i) => [id, split[i + 1]])) : undefined,
          exact: split[0] === 'x' ? Object.fromEntries(list(split.slice(1)).map((pair) => [`m${pair[0]}`, pair[1]])) : undefined,
          extras: x ? { subtotal: x[0], discountPct: x[1], servicePct: x[2], vatPct: x[3], discountAmount: x[4] } : undefined,
        }
      }),
      paid: list(data[4]).map((t) => ({ from: `m${t[0]}`, to: `m${t[1]}`, amount: t[2] })),
    })
    return bill && bill.members.length > 0 ? bill : null
  } catch {
    return null
  }
}

const accountLine = (m: Member | undefined): string => (m?.bin && m.account ? `${bankName(m.bin)} ${m.account}` : '')

/** The whole settlement as plain text for the group chat: every transfer, then where to send the money. */
export function billText(bill: Bill): string {
  const member = (id: string) => bill.members.find((m) => m.id === id)
  const transfers = settle(summarize(bill))
  const lines = [`${bill.title || 'Chia tiền'}: tổng ${formatMoney(totalSpent(bill))}, ${bill.members.length} người`]
  if (transfers.length === 0) return [...lines, 'Đã xong, không ai nợ ai.'].join('\n')
  for (const t of transfers) lines.push(`• ${member(t.from)?.name ?? '?'} trả ${member(t.to)?.name ?? '?'} ${formatMoney(t.amount)}`)
  // One line per receiver, however many people pay them.
  const receivers = bill.members.filter((m) => accountLine(m) && transfers.some((t) => t.to === m.id))
  if (receivers.length) lines.push('', 'Tài khoản nhận:', ...receivers.map((m) => `• ${m.name}: ${accountLine(m)}`))
  lines.push('', 'Mọi người chuyển giúp nha, cảm ơn cả nhà!')
  return lines.join('\n')
}

/** A polite nudge for one transfer, ready to paste to the person who owes. */
export function reminderText(bill: Bill, t: Transfer): string {
  const member = (id: string) => bill.members.find((m) => m.id === id)
  const to = member(t.to)
  const what = bill.title ? `tiền ${bill.title} ` : ''
  const lines = [`${member(t.from)?.name ?? 'Bạn'} ơi, ${what}bạn chuyển ${to?.name ?? '?'} ${formatMoney(t.amount)} nha.`]
  if (accountLine(to)) lines.push(`STK ${to?.name}: ${accountLine(to)}`)
  lines.push('Cảm ơn bạn!')
  return lines.join('\n')
}
