import { complete, evaluate, isCalculation, parsePaste, press, pretty, prettyExpr } from '@/lib/calculator'

const run = (expr: string) => { const r = evaluate(expr); return r.ok ? r.text : r.error }
const type = (...keys: string[]) => keys.reduce(press, '')

describe('evaluate', () => {
  it.each([
    ['2+3*4', '14'], ['(2+3)*4', '20'], ['10/4', '2.5'], ['-3*-2', '6'], ['2*-(3+1)', '-8'], ['8/2/2', '2'], ['10-3-2', '5'], ['--5', '5'],
    ['0.1+0.2', '0.3'], ['0.1*3-0.3', '0'], ['1/3*3', '1'], ['5.+.5', '5.5'],
    ['100+10%', '110'], ['200-10%', '180'], ['50%', '0.5'], ['200*10%', '20'], ['100+50+10%', '165'], ['100+10%*2', '100.2'], ['1000000+8%-10%', '972000'],
    ['123456789*987654321', '121932631112635269'], ['1234567890123.25*2', '2469135780246.5'],
    ['1/3', '0.333333333333'], ['2/3', '0.666666666667'], ['1000000000000/3', '333333333333.33'], ['1/8', '0.125'],
    ['99999999999*99999999999*99999999999', '9.9999999997e32'], ['1/30000000000', '3.33333333333e-11'], ['1/100000000000', '1e-11'], ['99999999999999*99999999999999', '1e28'], ['0*5', '0'], ['0/-5', '0'],
  ])('%s = %s', (expr, want) => expect(run(expr)).toBe(want))

  it('reports division by zero', () => {
    expect([run('5/0'), run('5/(2-2)'), run('5/0%')]).toEqual(Array(3).fill('Không chia được cho 0'))
  })
  it('works on what is there while typing', () => {
    expect([run('5+'), run('2*(3+4'), run('2*(3+('), run('2*-')]).toEqual(['5', '14', '6', '2'])
    expect([run(''), run('('), run('-')]).toEqual(['', '', ''])
  })
  it('agrees with the language on random expressions', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const make = (depth: number): string => (depth === 0 || rnd(4) === 0 ? String(rnd(99) + 1) : `(${make(depth - 1)}${'+-*/'[rnd(4)]}${make(depth - 1)})`)
    for (let i = 0; i < 500; i++) {
      const expr = make(4)
      const want = Function(`return ${expr}`)() as number
      const got = evaluate(expr)
      if (got.ok) expect(Math.abs(Number(got.text) - want)).toBeLessThanOrEqual(Math.abs(want) * 1e-9 + 1e-9)
      else expect(Math.abs(want) > 1e12 || !Number.isFinite(want)).toBe(true)
    }
  })
  it('carries enough digits to go on from a rounded result', () => {
    const third = evaluate('1/3')
    expect(third.ok && run(`${third.carry}*3`)).toBe('1')
    expect(third.ok && prettyExpr(`${third.carry}*`)).toBe('0.333333333333 × ')
    expect(third.ok && press(`7+${third.carry}`, '⌫')).toBe('7+')
  })
})

describe('press', () => {
  it('builds expressions and ignores keys that make no sense', () => {
    expect(type('0', '0', '7')).toBe('7')
    expect(type('2', '5', '000')).toBe('25000')
    expect([type('000'), type('0', '000'), type('5', '+', '000')]).toEqual(['0', '0', '5+0'])
    expect(type('1', '.', '5', '.', '2')).toBe('1.52')
    expect(type('.', '5')).toBe('0.5')
    expect(type('*', '/', '+', '5')).toBe('5')
    expect(type('5', '+', '*')).toBe('5*')
    expect(type('5', '*', '-', '3')).toBe('5*-3')
    expect(type('5', '*', '-', '+')).toBe('5+')
    expect(type('5', '-', '-')).toBe('5-')
    expect(type('-', '+')).toBe('-')
    expect(type('5', '%', '%')).toBe('5%')
    expect(type('5', '%', '3')).toBe('5%*3')
    expect(type('2', '()', '3', '+', '4', '()', '5')).toBe('2*(3+4)*5')
    expect(type(')', '(', ')', '4', ')', ')')).toBe('(4)')
    expect(type('1', '2', '⌫', '⌫', '⌫')).toBe('')
  })
  it('stops at 21 digits a number', () => expect(type(...Array(30).fill('9'))).toHaveLength(21))
  it('never builds something that cannot be worked out', () => {
    const keys = ['0', '7', '000', '.', '+', '-', '*', '/', '%', '()', '⌫']
    let seed = 3
    for (let i = 0; i < 400; i++) {
      let expr = ''
      for (let k = 0; k < 25; k++) {
        expr = press(expr, keys[(seed = (seed * 48271) % 2147483647) % keys.length])
        expect([expr, run(expr) === 'Phép tính chưa đúng']).toEqual([expr, false])
      }
    }
  })
})

it('writes numbers and signs for people', () => {
  expect(pretty('-1234567.5')).toBe('−1\u202f234\u202f567.5')
  expect(prettyExpr('-1500*-(2+3)/4%')).toBe('−1\u202f500 × −(2 + 3) ÷ 4%')
})

it('knows when there is nothing to work out', () => {
  expect(['5', '-5', '5+', '(5', '5%', '5+1', '-(5-1)'].map(isCalculation)).toEqual([false, false, false, false, true, true, true])
  expect(complete('2*(3+(4-')).toBe('2*(3+(4))')
})

it('reads pasted numbers and calculations', () => {
  const cases: [string, string | null][] = [
    ['1.234.567', '1234567'], ['1,234,567.5', '1234567.5'], ['1.234.567,5', '1234567.5'], ['26.500đ', '26500'], ['1,234', '1234'], ['12,5', '12.5'], ['1.234', '1.234'],
    ['1 234 567', '1234567'], ['1\u202f234', '1234'], ['12 × 3 =', '12*3'], ['(1.000.000 + 500.000) : 3', '(1000000+500000)/3'], ['200.000đ + 8%', '200000+8%'], ['7/0', '7/0'],
    ['hello', null], ['', null], ['1..2', null], ['1,2,3', null], ['2 3', null], ['12 345 6', null], ['5 000 000 + 1 500', '5000000+1500'], ['5+*3', null], ['1.2.3', null],
  ]
  for (const [text, want] of cases) expect([text, parsePaste(text)]).toEqual([text, want])
})
