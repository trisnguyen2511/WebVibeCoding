import { BANKS, crc16, transferMessage, vietQrPayload } from '@/lib/vietqr'

describe('VietQR payload', () => {
  it('CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1')
  })

  it('builds the exact NAPAS text (cross-checked with the vietnam-qr-pay library)', () => {
    expect(vietQrPayload({ bin: '970436', account: '0123456789', amount: 125000, message: 'An trả tiền lẩu' }))
      .toBe('00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA5303704540612500058' + '02VN62190815An tra tien lau6304' + crc16('00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA530370454061250005802VN62190815An tra tien lau6304'))
  })

  it('refuses unknown banks, bad accounts and bad amounts', () => {
    const good = { bin: '970436', account: '0123456789', amount: 1000 }
    expect(vietQrPayload(good)).not.toBeNull()
    expect(vietQrPayload({ ...good, bin: '000000' })).toBeNull()
    expect(vietQrPayload({ ...good, account: '12 34' })).toBeNull()
    for (const amount of [0, -5, 1.5, NaN]) expect(vietQrPayload({ ...good, amount })).toBeNull()
  })

  it('messages are short plain ASCII', () => {
    expect(transferMessage('Đức trả: ăn lẩu 🍲 ở Đà Lạt tối thứ bảy')).toMatch(/^[A-Za-z0-9 ]{1,25}$/)
  })

  it('bank BINs are unique 6-digit codes', () => {
    expect(new Set(BANKS.map((b) => b.bin)).size).toBe(BANKS.length)
    for (const b of BANKS) expect(b.bin).toMatch(/^\d{6}$/)
  })
})
