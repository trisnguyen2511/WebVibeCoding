import { quickAnswers } from '@/lib/quick-answer'

const NOW = new Date(2026, 11, 28, 19, 0).getTime()
const ask = (q: string) => quickAnswers(q, NOW).map((a) => `${a.kind} ${a.copy}`)

it('works out sums, with the way Vietnamese amounts are written', () => {
  const cases: [string, string][] = [
    ['15% * 2tr', '300000'], ['2tr5 + 300k', '2800000'], ['15% của 1,5 tỷ', '225000000'], ['1.500.000 + 200.000', '1700000'], ['2 triệu chia 4', '500000'],
    ['3 x 4', '12'], ['(1+2)*3=', '9'], ['100 - 20%', '80'], ['2tr', '2000000'], ['45k*3', '135000'], ['0.1+0.2', '0.3'], ['1,5tr/2', '750000'], ['3 tỉ 2', ''],
  ]
  for (const [q, want] of cases) expect([q, ask(q)]).toEqual([q, want ? [`math ${want}`] : []])
})

it('leaves searches for tools alone', () => {
  for (const q of ['', '5', 'color', 'xi dach', 'aes', '2048', '3d', 'markdown', 'k', 'tr', '#', '#xyz', 'c++', 'json-tools', '0912-345-678', '0912345678', '1/0', 'qr code 2', '12 tran', 'dad', '99/99/2026']) expect([q, ask(q)]).toEqual([q, []])
})

it('answers dates, timestamps and colours', () => {
  expect(quickAnswers('28/12', NOW)[0]).toMatchObject({ kind: 'date', text: 'Thứ Hai 28/12/2026', copy: 'Thứ Hai 28/12/2026 (20/11 âm lịch)' })
  expect(ask('10/2')).toEqual(['date Thứ Ba 10/02/2026 (23/12 âm lịch)', 'math 5'])
  expect(ask('30/2')).toEqual(['math 15'])
  expect(ask('2026-12-28')).toEqual(ask('28/12/2026'))
  expect(ask('28/12/2026')).toHaveLength(1)
  expect(quickAnswers('2/9/2027', NOW)[0].note).toContain('Quốc khánh')
  expect(quickAnswers(String(Math.floor(NOW / 1000)), NOW)[0]).toMatchObject({ kind: 'time', text: '28/12/2026 19:00:00' })
  expect(quickAnswers('#7c3aed', NOW)[0]).toMatchObject({ copy: '#7C3AED', note: expect.stringContaining('rgb(124, 58, 237)'), href: '/tools/color-palette?color=%237c3aed' })
  expect(ask('hsl(0, 100%, 50%)')).toEqual(['color #FF0000'])
})
