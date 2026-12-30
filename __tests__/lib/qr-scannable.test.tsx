/** @jest-environment node */
// Every kind of code this tool makes, in every colour it offers, drawn the way the page draws it and read back by the scanner's own decoder.
import jsQR from 'jsqr'
import { QRCodeSVG } from 'qrcode.react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  QR_COLORS, QR_LEVELS, byteLength, contactPayload, emailPayload, eventPayload, fitLevel, phonePayload, placePayload, readScanned, smsPayload, wifiPayload,
  type QrLevel,
} from '@/lib/qr-code'
import { vietQrPayload } from '@/lib/vietqr'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** The squares of the SVG the page saves, painted as a bitmap `scale` pixels per square. */
function paint(value: string, level: QrLevel, margin: number, fg: string, bg: string, scale = 4): { data: Uint8ClampedArray; size: number } {
  const svg = renderToStaticMarkup(<QRCodeSVG value={value} level={level} marginSize={margin} fgColor={fg} bgColor={bg} />)
  const cells = Number(/viewBox="0 0 (\d+) /.exec(svg)![1])
  const dark = /<path fill="[^"]+" d="([^"]+)" shape-rendering[^>]*><\/path><path fill="[^"]+" d="([^"]+)"/.exec(svg)![2]
  const size = cells * scale
  const data = new Uint8ClampedArray(size * size * 4)
  const fill = (x0: number, y0: number, w: number, [r, g, b]: number[]) => {
    for (let y = y0 * scale; y < (y0 + 1) * scale; y++) for (let x = x0 * scale; x < (x0 + w) * scale; x++) data.set([r, g, b, 255], (y * size + x) * 4)
  }
  for (let y = 0; y < cells; y++) fill(0, y, cells, rgb(bg))
  let runs = 0
  for (const m of Array.from(dark.matchAll(/M(\d+)[ ,]+(\d+)\s*h(\d+)v1H\d+z/g))) { fill(Number(m[1]), Number(m[2]), Number(m[3]), rgb(fg)); runs++ }
  expect(runs).toBeGreaterThan(20)
  return { data, size }
}

const read = (value: string, level: QrLevel, margin: number, fg: string, bg: string) => {
  const { data, size } = paint(value, level, margin, fg, bg)
  return jsQR(data, size, size, { inversionAttempts: 'dontInvert' })?.data ?? null
}

const CODES: Record<string, string> = {
  link: 'https://example.vn/thực-đơn?bàn=12&x=1',
  text: 'Xin chào, đây là chữ thường có dấu: ắ ề ỗ ự 😀',
  wifi: wifiPayload({ ssid: 'Quán; "Cà phê": 1', password: 'a\\b;c:d,e"f', security: 'WPA', hidden: true })!,
  transfer: vietQrPayload({ bin: '970436', account: '0123456789', amount: 150000, message: 'Tiền cà phê' })!,
  contact: contactPayload({ name: 'Nguyễn Văn A; B', phone: '+84 90 123 4567', email: 'a@b.vn', org: 'Cty X, Y' })!,
  phone: phonePayload('+84 90 123 4567')!,
  sms: smsPayload({ phone: '0901234567', message: 'Mẹ ơi: con về trễ; 8h, nhé\nYêu mẹ' })!,
  email: emailPayload({ to: 'an@cty.vn', subject: 'Họp 9:00 & ăn trưa?', body: 'Chào anh,\ndòng 2 = 100%' })!,
  place: placePayload({ lat: 10.7769, lng: 106.7009 }, 'maps')!,
  geo: placePayload({ lat: 10.7769, lng: 106.7009 }, 'geo')!,
  event: eventPayload({ title: 'Tất niên; lớp 12A, 2026', start: '2026-12-31T19:00', end: '', allDay: false, location: 'Quán Ốc: 12, Lê Lợi', note: 'Mang quà\nKhông trễ' })!,
}

describe('codes really scan', () => {
  it('has a code for every kind', () => {
    for (const [kind, value] of Object.entries(CODES)) expect(`${kind}: ${typeof value}`).toBe(`${kind}: string`)
  })

  for (const color of QR_COLORS) {
    it(`reads every kind in ${color.id}, with and without the white edge`, () => {
      for (const [kind, value] of Object.entries(CODES)) {
        const level = fitLevel('auto', byteLength(value))!
        expect(`${kind} ${read(value, level, 3, color.fg, color.bg)}`).toBe(`${kind} ${value}`)
        expect(`${kind} ${read(value, level, 0, color.fg, color.bg)}`).toBe(`${kind} ${value}`)
      }
    })
  }

  it('reads every error-correction level', () => {
    for (const level of QR_LEVELS) for (const color of QR_COLORS) expect(read(CODES.event, level, 3, color.fg, color.bg)).toBe(CODES.event)
  })

  it('reads a long text at the level the page falls back to', () => {
    const long = 'Phở bò tái nạm gầu gân sách. '.repeat(40)
    expect(byteLength(long)).toBeGreaterThan(1273)
    for (const wanted of ['auto', 'H', 'Q'] as const) {
      const level = fitLevel(wanted, byteLength(long))!
      expect(read(long, level, 3, '#08080E', '#FFFFFF')).toBe(long)
    }
  })

  it('what was read is recognised as what was made', () => {
    const kinds = Object.entries(CODES).map(([kind, value]) => `${kind}→${readScanned(read(value, 'M', 3, '#08080E', '#FFFFFF') ?? '').kind}`)
    expect(kinds).toEqual(['link→url', 'text→text', 'wifi→wifi', 'transfer→transfer', 'contact→contact', 'phone→phone', 'sms→sms', 'email→email', 'place→url', 'geo→place', 'event→event'])
  })

  it('light squares on a dark ground are not read by a strict scanner — which is why no such pair is offered', () => {
    expect(read(CODES.link, 'M', 3, '#FFFFFF', '#08080E')).toBeNull()
  })
})
