import { contactPayload, missingScheme, readScanned, wifiPayload } from '@/lib/qr-code'
import { crc16, parseVietQr, vietQrPayload } from '@/lib/vietqr'

it('wi-fi survives the special characters', () => {
  const wifi = { ssid: 'Quán; "Cà phê": 1', password: 'a\\b;c:d,e"f', security: 'WPA' as const, hidden: true }
  expect(wifiPayload({ ...wifi, ssid: 'a;b', password: 'x:y', hidden: false })).toBe('WIFI:T:WPA;S:a\\;b;P:x\\:y;;')
  expect(readScanned(wifiPayload(wifi)!)).toEqual({ kind: 'wifi', ...wifi })
  expect(wifiPayload({ ...wifi, password: '' })).toBeNull()
  expect(readScanned(wifiPayload({ ssid: 'free', password: 'left over', security: 'nopass', hidden: false })!)).toEqual({ kind: 'wifi', ssid: 'free', password: '', security: 'nopass', hidden: false })
  // other generators order the fields differently
  expect(readScanned('WIFI:S:Nhà;P:12345678;T:WPA2;;')).toMatchObject({ ssid: 'Nhà', password: '12345678', security: 'WPA' })
})

it('contacts go out and back', () => {
  const c = { name: 'Nguyễn Văn A; B', phone: '+84 90 123 4567', email: 'a@b.vn', org: 'Cty X, Y' }
  expect(readScanned(contactPayload(c)!)).toEqual({ kind: 'contact', ...c, phone: '+84901234567' })
  expect(contactPayload({ ...c, phone: ' ', email: '' })).toBeNull()
})

it('transfers go out and back, with and without an amount', () => {
  const to = { bin: '970436', account: '0123456789' }
  expect(readScanned(vietQrPayload({ ...to, amount: 50000, message: 'Tiền cà phê' })!)).toEqual({ kind: 'transfer', ...to, amount: 50000, message: 'Tien ca phe' })
  const open = vietQrPayload(to)!
  expect(open.slice(0, 12)).toBe('000201010211')
  expect(parseVietQr(open)).toEqual({ ...to, amount: null, message: '' })
  expect(parseVietQr(open.replace('0123456789', '0123456780'))).toBeNull() // altered: checksum no longer fits
  const broken = '00020138999704366304'
  expect(parseVietQr(broken + crc16(broken))).toBeNull()
})

it('tells links from text', () => {
  expect(readScanned(' https://shop.vn/a?b=1 ')).toEqual({ kind: 'url', url: 'https://shop.vn/a?b=1', host: 'shop.vn' })
  for (const t of ['javascript:alert(1)', 'https://', 'https://a b', 'xin chào', '', 'WIFI:', 'BEGIN:VCARD']) expect(readScanned(t)).toEqual({ kind: 'text' })
  expect(['shop.vn', 'a.b.com/x?y', 'https://a.vn', 'xin chào', 'a@b.vn', '1.5', 'v1.2.3'].map(missingScheme)).toEqual([true, true, false, false, false, false, false])
})
