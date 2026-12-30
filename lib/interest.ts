import { salaryText } from './salary'
import { parseMoney } from './split-bill'

// Savings and loans, month by month, in whole đồng.

export const MAX_MONEY = 1_000_000_000_000
export const MAX_MONTHS = 480

/** "500" and "1,5" mean millions, like a salary; "2 tỷ", "1 tỷ 2", "1,25 tỷ" are read too. */
export function readAmount(text: string): number | null {
  const t = text.trim().toLowerCase().normalize('NFC')
  if (!t) return null
  const big = /^(\d+(?:[.,]\d{1,3})?)\s*(?:tỷ|tỉ|ty|ti)\s*(\d{1,3})?$/.exec(t)
  if (big) {
    // "1 tỷ 2" is 1.2 billion, "1 tỷ 250" is 1.25 billion.
    if (big[2] && /[.,]/.test(big[1])) return null
    const value = Math.round((Number(big[1].replace(',', '.')) + (big[2] ? Number(`0.${big[2]}`) : 0)) * 1e9)
    return value > 0 && value <= MAX_MONEY ? value : null
  }
  return parseMoney(salaryText(t.replace(/\s*(triệu|trieu)\s*/g, 'tr')))
}

/** "7,5" or "7.5" percent a year; null outside 0–100. */
export function readRate(text: string): number | null {
  const t = text.trim().replace(/\s*%.*$/, '').replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(t)) return null
  const rate = Number(t)
  return rate >= 0 && rate <= 100 ? rate : null
}

// ── Savings ──────────────────────────────────────────────────────

export interface SavingsInput {
  principal: number
  /** Added at the start of every month from the second one. */
  monthly: number
  /** Percent a year. */
  rate: number
  months: number
  /** Interest joins the balance every this many months; 0 = paid once, at the end. */
  every: number
}

export interface SavingsRow { month: number; deposited: number; interest: number; balance: number }
export interface Savings { deposited: number; interest: number; final: number; rows: SavingsRow[] }

export function savings({ principal, monthly, rate, months, every }: SavingsInput): Savings {
  const i = rate / 100 / 12
  let balance = principal
  let waiting = 0
  let deposited = principal
  const rows: SavingsRow[] = []
  for (let month = 1; month <= months; month++) {
    if (month > 1) { balance += monthly; deposited += monthly }
    waiting += balance * i
    if ((every > 0 && month % every === 0) || month === months) { balance += waiting; waiting = 0 }
    rows.push({ month, deposited, interest: Math.round(balance + waiting - deposited), balance: Math.round(balance + waiting) })
  }
  const final = Math.round(balance)
  return { deposited, interest: final - deposited, final, rows }
}

// ── Loans ────────────────────────────────────────────────────────

export const LOAN_METHODS = [
  ['annuity', 'Trả đều mỗi tháng', 'Mỗi tháng một số tiền như nhau, gồm cả gốc lẫn lãi'],
  ['declining', 'Gốc đều, lãi giảm dần', 'Gốc chia đều, lãi tính trên số còn nợ nên tháng sau nhẹ hơn tháng trước'],
  ['flat', 'Lãi phẳng', 'Lãi luôn tính trên số vay ban đầu, kiểu vay tiêu dùng và trả góp'],
] as const
export type LoanMethod = (typeof LOAN_METHODS)[number][0]

export interface LoanInput {
  principal: number
  months: number
  /** Percent a year. */
  rate: number
  method: LoanMethod
  /** Months the first rate lasts; 0 = one rate for the whole loan. */
  introMonths: number
  /** Percent a year after the first rate ends. */
  laterRate: number
}

export interface LoanRow { month: number; payment: number; principal: number; interest: number; balance: number }
export interface Loan {
  rows: LoanRow[]
  totalInterest: number
  totalPaid: number
  /** Percent a year on the money actually still owed: what a flat rate really costs. */
  realRate: number
}

const annuity = (balance: number, i: number, months: number) => (i === 0 ? balance / months : (balance * i) / (1 - (1 + i) ** -months))

export function loan({ principal, months, rate, method, introMonths, laterRate }: LoanInput): Loan {
  const rows: LoanRow[] = []
  let balance = principal
  let payment = 0
  const even = Math.round(principal / months)
  for (let month = 1; month <= months; month++) {
    const i = (introMonths > 0 && month > introMonths ? laterRate : rate) / 100 / 12
    const interest = Math.round((method === 'flat' ? principal : balance) * i)
    // The monthly amount is set at the start and again when the rate changes.
    if (method === 'annuity' && (month === 1 || month === introMonths + 1)) payment = Math.round(annuity(balance, i, months - month + 1))
    // The last payment clears whatever rounding left over.
    const part = month === months ? balance : Math.min(balance, method === 'annuity' ? Math.max(0, payment - interest) : even)
    balance -= part
    rows.push({ month, payment: part + interest, principal: part, interest, balance })
  }
  const totalInterest = rows.reduce((sum, r) => sum + r.interest, 0)
  return { rows, totalInterest, totalPaid: principal + totalInterest, realRate: realRate(principal, rows.map((r) => r.payment)) }
}

/** The yearly rate at which the payments are worth exactly the money lent (monthly rate × 12). */
export function realRate(principal: number, payments: number[]): number {
  const worth = (i: number) => payments.reduce((sum, p, k) => sum + p / (1 + i) ** (k + 1), 0)
  if (worth(0) <= principal) return 0
  let [low, high] = [0, 1]
  for (let step = 0; step < 60; step++) {
    const mid = (low + high) / 2
    if (worth(mid) > principal) low = mid
    else high = mid
  }
  return ((low + high) / 2) * 12 * 100
}

/** The schedule as tab-separated text: pastes straight into Excel or Sheets. */
export function loanTable(rows: LoanRow[]): string {
  return ['Tháng\tTrả trong tháng\tGốc\tLãi\tCòn nợ', ...rows.map((r) => [r.month, r.payment, r.principal, r.interest, r.balance].join('\t'))].join('\n')
}

/** "5 năm", "1 năm 6 tháng", "9 tháng" */
export function monthsText(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [years && `${years} năm`, rest && `${rest} tháng`].filter(Boolean).join(' ') || '0 tháng'
}
