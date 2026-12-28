// Vietnamese gross ↔ net salary for a resident on a contract of 3 months or more.
// Every number set by law lives in this block; add a new entry to RULES when one changes.

export interface Rules {
  /** First day these rules apply, YYYY-MM-DD. */
  from: string
  label: string
  /** Lương cơ sở (= mức tham chiếu): social and health insurance stop at 20 times this. */
  base: number
  /** Regional minimum wages I–IV: unemployment insurance stops at 20 times this. */
  minWage: [number, number, number, number]
}

/** Newest first. Base: Nghị định 161/2026. Minimum wages: Nghị định 293/2025, then 399/2026. */
export const RULES: Rules[] = [
  { from: '2027-01-01', label: 'Từ 2027', base: 2_530_000, minWage: [5_700_000, 5_080_000, 4_450_000, 4_040_000] },
  { from: '2026-07-01', label: 'Nửa cuối 2026', base: 2_530_000, minWage: [5_310_000, 4_730_000, 4_140_000, 3_700_000] },
]

/** Nghị quyết 110/2025/UBTVQH15. */
export const SELF_DEDUCTION = 15_500_000
export const DEPENDENT_DEDUCTION = 6_200_000

/** Luật 109/2025/QH15: monthly taxable income up to `upTo` is taxed at `rate`. */
export const BRACKETS = [
  { upTo: 10_000_000, rate: 0.05 },
  { upTo: 30_000_000, rate: 0.1 },
  { upTo: 60_000_000, rate: 0.2 },
  { upTo: 100_000_000, rate: 0.3 },
  { upTo: Infinity, rate: 0.35 },
]

const EMPLOYEE = { social: 0.08, health: 0.015, unemployment: 0.01 }
const EMPLOYER = { social: 0.175, health: 0.03, unemployment: 0.01 }
const UNION = 0.02
const CAP = 20

export interface SalaryInput {
  rules: Rules
  /** 0–3 for regions I–IV. */
  region: number
  dependents: number
  /** Salary the insurance is paid on; null = the whole gross salary. */
  insured: number | null
  /** Taxed, but no insurance is paid on it. */
  bonus: number
}

export interface Salary {
  gross: number
  bonus: number
  social: number
  health: number
  unemployment: number
  insurance: number
  deductions: number
  taxable: number
  /** Tax owed in each bracket that is reached. */
  steps: { rate: number; amount: number; tax: number }[]
  tax: number
  net: number
  employerInsurance: number
  union: number
  employerCost: number
}

export function rulesOn(date: string): Rules {
  return RULES.find((r) => date >= r.from) ?? RULES[RULES.length - 1]
}

export function taxSteps(taxable: number): Salary['steps'] {
  let from = 0
  const steps: Salary['steps'] = []
  for (const { upTo, rate } of BRACKETS) {
    if (taxable <= from) break
    const amount = Math.min(taxable, upTo) - from
    steps.push({ rate, amount, tax: amount * rate })
    from = upTo
  }
  return steps
}

export function fromGross(gross: number, input: SalaryInput): Salary {
  const { rules, bonus } = input
  const paidOn = Math.min(input.insured ?? gross, gross)
  const main = Math.min(paidOn, CAP * rules.base)
  const jobless = Math.min(paidOn, CAP * rules.minWage[input.region])
  const social = Math.round(main * EMPLOYEE.social)
  const health = Math.round(main * EMPLOYEE.health)
  const unemployment = Math.round(jobless * EMPLOYEE.unemployment)
  const insurance = social + health + unemployment
  const deductions = SELF_DEDUCTION + input.dependents * DEPENDENT_DEDUCTION
  const taxable = Math.max(0, gross + bonus - insurance - deductions)
  const steps = taxSteps(taxable)
  const tax = Math.round(steps.reduce((sum, s) => sum + s.tax, 0))
  const employerInsurance = Math.round(main * (EMPLOYER.social + EMPLOYER.health) + jobless * EMPLOYER.unemployment)
  const union = Math.round(main * UNION)
  return {
    gross, bonus, social, health, unemployment, insurance, deductions, taxable, steps, tax,
    net: gross + bonus - insurance - tax,
    employerInsurance, union, employerCost: gross + bonus + employerInsurance + union,
  }
}

/** Smallest gross salary that pays out at least `net` (to the đồng, bonus included in `net`). */
export function fromNet(net: number, input: SalaryInput): Salary {
  let low = 0
  let high = net * 2 + 1 // nobody keeps less than half: top rate 35%, insurance 10.5%
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (fromGross(mid, input).net >= net) high = mid
    else low = mid + 1
  }
  return fromGross(low, input)
}

/** "30" and "22,5" mean millions here; anything else reads like other money fields ("30tr", "22.500.000"). */
export function salaryText(input: string): string {
  const t = input.trim()
  return /^\d{1,3}([.,]\d{1,2})?$/.test(t) ? `${t.replace('.', ',')}tr` : t
}
