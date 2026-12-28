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
    for (const [id, part] of Object.entries(splitEqually(e.amount, sharedBy))) {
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
    expenses.push({ id: typeof e.id === 'string' && e.id ? e.id : newId(), title: text(e.title, 60), amount: e.amount, payerId: e.payerId, sharedBy })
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
  const compact = [
    1,
    bill.title,
    bill.members.map((m) => (m.bin && m.account ? [m.name, m.bin, m.account] : [m.name])),
    bill.expenses.map((e) => [e.title, e.amount, at.get(e.payerId), e.sharedBy.length === bill.members.length ? 0 : e.sharedBy.map((id) => at.get(id))]),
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
    if (!Array.isArray(data) || data[0] !== 1) return null
    const list = (v: unknown): unknown[][] => (Array.isArray(v) ? v.filter((x): x is unknown[] => Array.isArray(x)) : [])
    const members = list(data[2])
    const bill = sanitizeBill({
      title: data[1],
      members: members.map((m, i) => ({ id: `m${i}`, name: m[0], bin: m[1], account: m[2] })),
      expenses: list(data[3]).map((e) => ({
        title: e[0],
        amount: e[1],
        payerId: `m${e[2]}`,
        sharedBy: e[3] === 0 ? members.map((_, i) => `m${i}`) : Array.isArray(e[3]) ? e[3].map((i) => `m${i}`) : [],
      })),
      paid: list(data[4]).map((t) => ({ from: `m${t[0]}`, to: `m${t[1]}`, amount: t[2] })),
    })
    return bill && bill.members.length > 0 ? bill : null
  } catch {
    return null
  }
}

/** Plain-text result to paste into a group chat. */
export function billText(bill: Bill): string {
  const name = (id: string) => bill.members.find((m) => m.id === id)?.name ?? '?'
  const transfers = settle(summarize(bill))
  const lines = [`${bill.title || 'Chia tiền'}: tổng ${formatMoney(totalSpent(bill))}, ${bill.members.length} người`]
  if (transfers.length === 0) lines.push('Đã xong, không ai nợ ai.')
  for (const t of transfers) {
    const to = bill.members.find((m) => m.id === t.to)
    const acc = to?.bin && to.account ? ` (${bankName(to.bin)} ${to.account})` : ''
    lines.push(`• ${name(t.from)} trả ${name(t.to)} ${formatMoney(t.amount)}${acc}`)
  }
  return lines.join('\n')
}
