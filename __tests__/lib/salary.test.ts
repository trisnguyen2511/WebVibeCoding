import { BRACKETS, RULES, fromGross, fromNet, rulesOn, salaryText, taxSteps, type SalaryInput } from '@/lib/salary'
import { parseMoney } from '@/lib/split-bill'

const input = (over: Partial<SalaryInput> = {}): SalaryInput => ({ rules: RULES[0], region: 0, dependents: 0, insured: null, bonus: 0, ...over })

it('matches published worked examples for 30 million', () => {
  expect(fromGross(30e6, input({ dependents: 1 }))).toMatchObject({ insurance: 3_150_000, taxable: 5_150_000, tax: 257_500, net: 26_592_500 })
  expect(fromGross(30e6, input())).toMatchObject({ social: 2_400_000, health: 450_000, unemployment: 300_000, taxable: 11_350_000, tax: 635_000, net: 26_215_000 })
})

it('brackets agree with the official short formulas', () => {
  const short = (t: number) => (t <= 10e6 ? t * 0.05 : t <= 30e6 ? t * 0.1 - 0.5e6 : t <= 60e6 ? t * 0.2 - 3.5e6 : t <= 100e6 ? t * 0.3 - 9.5e6 : t * 0.35 - 14.5e6)
  for (let t = 0; t <= 200e6; t += 333_333) expect(taxSteps(t).reduce((s, x) => s + x.tax, 0)).toBeCloseTo(short(t), 3)
  expect(taxSteps(0)).toEqual([])
  expect(taxSteps(10e6)).toHaveLength(1)
  expect(taxSteps(500e6)).toHaveLength(BRACKETS.length)
})

it('stops insurance at the ceilings', () => {
  const s = fromGross(200e6, input())
  expect([s.social, s.health, s.unemployment]).toEqual([4_048_000, 759_000, 1_140_000]) // 50.6M and 114M
  expect(fromGross(200e6, input({ region: 3, rules: RULES[1] })).unemployment).toBe(740_000) // 74M
  expect(s.employerCost).toBe(200e6 + Math.round(50.6e6 * 0.205 + 114e6 * 0.01) + 1_012_000)
})

it('insures a lower salary when told to, never more than the gross', () => {
  expect(fromGross(30e6, input({ insured: 6e6 })).insurance).toBe(630_000)
  expect(fromGross(5e6, input({ insured: 9e6 })).insurance).toBe(525_000)
  expect(fromGross(30e6, input({ bonus: 30e6 }))).toMatchObject({ insurance: 3_150_000, taxable: 41_350_000, tax: 4_770_000 })
})

it('net → gross undoes gross → net everywhere', () => {
  for (const over of [{}, { dependents: 3 }, { insured: 6e6 }, { region: 2, rules: RULES[1] }]) {
    for (let g = 1e6; g < 400e6; g = Math.round(g * 1.13) + 1) {
      const { net } = fromGross(g, input(over))
      const back = fromNet(net, input(over))
      expect(back.net).toBe(net)
      expect(Math.abs(back.gross - g)).toBeLessThanOrEqual(2)
    }
  }
  expect(fromNet(0, input()).gross).toBe(0)
})

it('picks the rules for the day', () => {
  expect(['2026-07-01', '2026-12-31', '2027-01-01', '2030-01-01', '2020-01-01'].map((d) => rulesOn(d).from)).toEqual(['2026-07-01', '2026-07-01', '2027-01-01', '2027-01-01', '2026-07-01'])
})

it('reads short amounts as millions', () => {
  const read = (t: string) => parseMoney(salaryText(t))
  expect(['30', '22,5', '22.5', '30tr', '22tr5', '18.500.000', '18500000', 'abc'].map(read)).toEqual([30e6, 22.5e6, 22.5e6, 30e6, 22.5e6, 18.5e6, 18.5e6, null])
})
