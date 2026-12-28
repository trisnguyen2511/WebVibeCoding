// VietQR (NAPAS 247) payload builder — the EMVCo text every Vietnamese banking
// app reads from a transfer QR. Built locally: no account number is sent anywhere.

export interface Bank {
  bin: string
  name: string
}

/** Banks that accept incoming VietQR transfers. BINs are NAPAS-issued — never edit one by hand. */
export const BANKS: Bank[] = [
  { bin: '970425', name: 'ABBANK' },
  { bin: '970416', name: 'ACB' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970409', name: 'Bac A Bank' },
  { bin: '970438', name: 'BaoViet Bank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970454', name: 'BVBank' },
  { bin: '546034', name: 'CAKE' },
  { bin: '970446', name: 'Co-opBank' },
  { bin: '970431', name: 'Eximbank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970452', name: 'KienlongBank' },
  { bin: '970449', name: 'LPBank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970426', name: 'MSB' },
  { bin: '970428', name: 'Nam A Bank' },
  { bin: '970419', name: 'NCB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970430', name: 'PGBank' },
  { bin: '970412', name: 'PVcomBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970400', name: 'SaigonBank' },
  { bin: '970429', name: 'SCB' },
  { bin: '970440', name: 'SeABank' },
  { bin: '970443', name: 'SHB' },
  { bin: '970424', name: 'Shinhan Bank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '963388', name: 'Timo' },
  { bin: '970423', name: 'TPBank' },
  { bin: '546035', name: 'Ubank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970427', name: 'VietABank' },
  { bin: '970433', name: 'VietBank' },
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970432', name: 'VPBank' },
]

export function bankName(bin: string): string | null {
  return BANKS.find((b) => b.bin === bin)?.name ?? null
}

export function isValidAccount(account: string): boolean {
  return /^[A-Za-z0-9]{4,19}$/.test(account)
}

/** One EMVCo field: 2-digit id, 2-digit length, value. */
function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value
}

/** CRC-16/CCITT-FALSE, as 4 uppercase hex digits. */
export function crc16(text: string): string {
  let crc = 0xffff
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const MAX_MESSAGE = 25

/** Banks only take plain ASCII here: accents dropped, other symbols become spaces. */
export function transferMessage(text: string): string {
  return text
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ')
    .trim().slice(0, MAX_MESSAGE).trim()
}

export interface TransferQr {
  bin: string
  account: string
  /** Whole đồng. */
  amount: number
  message?: string
}

/** QR text for a transfer, or null when the bank, account or amount can't make a valid one. */
export function vietQrPayload({ bin, account, amount, message = '' }: TransferQr): string | null {
  if (!bankName(bin) || !isValidAccount(account)) return null
  if (!Number.isInteger(amount) || amount <= 0 || amount > 9_999_999_999) return null
  const beneficiary = tlv('00', bin) + tlv('01', account)
  const info = transferMessage(message)
  const body =
    tlv('00', '01') +
    tlv('01', '12') + // one-time QR: the amount is fixed
    tlv('38', tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')) +
    tlv('53', '704') + // VND
    tlv('54', String(amount)) +
    tlv('58', 'VN') +
    (info ? tlv('62', tlv('08', info)) : '') +
    '6304'
  return body + crc16(body)
}
