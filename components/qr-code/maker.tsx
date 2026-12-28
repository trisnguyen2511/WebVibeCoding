'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { Chip, FIELD, FOCUS, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { DENSE_BYTES, MAX_BYTES, byteLength, contactPayload, missingScheme, wifiPayload, type WifiSecurity } from '@/lib/qr-code'
import { saveFile } from '@/lib/save-file'
import { formatMoney, parseMoney } from '@/lib/split-bill'
import { BANKS, bankName, isValidAccount, transferMessage, vietQrPayload } from '@/lib/vietqr'

type Kind = 'text' | 'wifi' | 'transfer' | 'contact'
const KINDS: [Kind, string][] = [['text', 'Link / chữ'], ['wifi', 'Wi-Fi'], ['transfer', 'Chuyển khoản'], ['contact', 'Danh bạ']]

/** Only the receiving account is remembered: it is the one thing people reuse, and it is not a secret. */
const LS_KEY = 'wv-qr-account'

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-fg/70">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-fg/60">{hint}</span>}
    </label>
  )
}

export function Maker() {
  const [kind, setKind] = useState<Kind>('text')
  const [text, setText] = useState('')
  const [wifi, setWifi] = useState({ ssid: '', password: '', security: 'WPA' as WifiSecurity, hidden: false })
  const [bank, setBank] = useState({ bin: '', account: '' })
  const [pay, setPay] = useState({ amount: '', message: '' })
  const [contact, setContact] = useState({ name: '', phone: '', email: '', org: '' })
  const canvas = useRef<HTMLCanvasElement>(null)
  const vector = useRef<SVGSVGElement>(null)

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null')
      if (typeof saved !== 'object' || saved === null) return
      const { bin, account } = saved as Record<string, unknown>
      if (typeof bin === 'string' && bankName(bin) && typeof account === 'string') setBank({ bin, account })
    } catch { /* nothing saved, or storage blocked */ }
  }, [])

  const account = bank.account.replace(/[\s.-]/g, '')
  const amount = pay.amount.trim() ? parseMoney(pay.amount) : undefined
  const badAccount = account !== '' && !isValidAccount(account)

  const payload =
    kind === 'text' ? text.trim() || null
    : kind === 'wifi' ? wifiPayload(wifi)
    : kind === 'contact' ? contactPayload(contact)
    : amount === null ? null : vietQrPayload({ bin: bank.bin, account, amount, message: pay.message })

  const bytes = payload ? byteLength(payload) : 0
  const tooLong = bytes > MAX_BYTES
  const shown = payload && !tooLong ? payload : null
  // Thinner error correction keeps long texts readable; short ones survive a crease or a logo.
  const level = bytes > DENSE_BYTES ? 'L' as const : 'M' as const

  useEffect(() => {
    if (!bank.bin || !isValidAccount(account)) return
    try { localStorage.setItem(LS_KEY, JSON.stringify({ bin: bank.bin, account })) } catch { /* storage full or blocked */ }
  }, [bank.bin, account])

  const fileName = `qr-${kind === 'text' ? 'link' : kind === 'transfer' ? 'chuyen-khoan' : kind === 'contact' ? 'danh-ba' : 'wifi'}`

  const savePng = () => canvas.current?.toBlob((blob) => {
    if (blob) void saveFile(new File([blob], `${fileName}.png`, { type: 'image/png' }))
  })

  const saveSvg = () => {
    if (!vector.current) return
    const svg = new XMLSerializer().serializeToString(vector.current)
    void saveFile(new File([svg], `${fileName}.svg`, { type: 'image/svg+xml' }))
  }

  const empty =
    tooLong ? 'Nội dung quá dài cho một mã QR.'
    : kind === 'text' ? 'Nhập nội dung để tạo mã.'
    : kind === 'wifi' ? 'Nhập tên mạng và mật khẩu.'
    : kind === 'contact' ? 'Nhập tên, kèm số điện thoại hoặc email.'
    : 'Chọn ngân hàng và nhập số tài khoản.'

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Loại mã">
          {KINDS.map(([k, label]) => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{label}</Chip>)}
        </div>

        {kind === 'text' && (
          <div>
            <Field label="Link hoặc nội dung">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder="https://…" className={`${FIELD} resize-y py-3`} />
            </Field>
            {missingScheme(text) && (
              <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-fg/70">
                Thiếu https:// thì điện thoại chỉ hiện chữ, không mở trang.
                <button type="button" onClick={() => setText(`https://${text.trim()}`)} className={`${QUIET} text-accent-soft`}>Thêm https://</button>
              </p>
            )}
          </div>
        )}

        {kind === 'wifi' && (
          <div className="space-y-3">
            <Field label="Tên mạng (SSID)">
              <input value={wifi.ssid} onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={FIELD} />
            </Field>
            <Field label="Bảo mật">
              <select value={wifi.security} onChange={(e) => setWifi({ ...wifi, security: e.target.value as WifiSecurity })} className={FIELD}>
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Không có mật khẩu</option>
              </select>
            </Field>
            {wifi.security !== 'nopass' && (
              <Field label="Mật khẩu" hint="Không được lưu lại và không rời khỏi máy này.">
                <input value={wifi.password} onChange={(e) => setWifi({ ...wifi, password: e.target.value })} maxLength={63} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${FIELD} font-mono`} />
              </Field>
            )}
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-fg/80">
              <input type="checkbox" checked={wifi.hidden} onChange={(e) => setWifi({ ...wifi, hidden: e.target.checked })} className="h-5 w-5 accent-accent" />
              Mạng ẩn
            </label>
          </div>
        )}

        {kind === 'transfer' && (
          <div className="space-y-3">
            <Field label="Ngân hàng nhận">
              <select value={bank.bin} onChange={(e) => setBank({ ...bank, bin: e.target.value })} className={FIELD}>
                <option value="">Chọn ngân hàng</option>
                {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Số tài khoản" hint={badAccount ? <span role="alert" className="text-red-400 [[data-theme=light]_&]:text-red-700">Số tài khoản gồm 4–19 chữ hoặc số.</span> : undefined}>
              <input value={bank.account} onChange={(e) => setBank({ ...bank, account: e.target.value })} autoComplete="off" autoCapitalize="none" className={`${FIELD} font-mono`} />
            </Field>
            <Field
              label="Số tiền (bỏ trống để người chuyển tự nhập)"
              hint={amount === null ? <span role="alert" className="text-red-400 [[data-theme=light]_&]:text-red-700">Chưa đọc được số tiền. Ví dụ: 50k, 1tr2, 250.000</span> : amount ? <span className="font-mono text-accent-soft">{formatMoney(amount)}</span> : undefined}
            >
              <input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} placeholder="50k" autoComplete="off" className={`${FIELD} font-mono`} />
            </Field>
            <Field label="Nội dung chuyển khoản" hint={pay.message && transferMessage(pay.message) !== pay.message.trim() ? <>Sẽ gửi là: <span className="font-mono">{transferMessage(pay.message) || '(trống)'}</span></> : undefined}>
              <input value={pay.message} onChange={(e) => setPay({ ...pay, message: e.target.value })} maxLength={60} autoComplete="off" className={FIELD} />
            </Field>
          </div>
        )}

        {kind === 'contact' && (
          <div className="space-y-3">
            <Field label="Họ tên"><input value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} maxLength={80} className={FIELD} /></Field>
            <Field label="Số điện thoại"><input type="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} maxLength={20} className={`${FIELD} font-mono`} /></Field>
            <Field label="Email"><input type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} maxLength={100} autoCapitalize="none" className={FIELD} /></Field>
            <Field label="Công ty (không bắt buộc)"><input value={contact.org} onChange={(e) => setContact({ ...contact, org: e.target.value })} maxLength={80} className={FIELD} /></Field>
          </div>
        )}
      </section>

      <section aria-label="Mã QR" className="rounded-2xl border border-border bg-surface p-4 text-center sm:p-5 md:sticky md:top-20">
        {shown ? (
          <>
            <div className="mx-auto w-fit rounded-2xl bg-white p-1">
              <QRCodeCanvas ref={canvas} value={shown} size={1024} marginSize={3} level={level} bgColor="#FFFFFF" fgColor="#08080E" style={{ width: 240, height: 240 }} role="img" aria-label="Mã QR vừa tạo" />
              <div hidden><QRCodeSVG ref={vector} value={shown} size={1024} marginSize={3} level={level} /></div>
            </div>
            {bytes > DENSE_BYTES && <p className="mt-3 text-xs text-fg/70">Nội dung dài nên mã khá dày, nên in to hoặc rút gọn.</p>}
            {kind === 'transfer' && <p className="mt-3 text-xs text-fg/70">Quét thử bằng app ngân hàng và kiểm tra tên người nhận trước khi gửi mã đi.</p>}
            <button type="button" onClick={savePng} className={`mt-4 w-full ${PRIMARY}`}>Lưu ảnh PNG</button>
            <button type="button" onClick={saveSvg} className={`mt-2 w-full ${SECONDARY}`}>Lưu SVG để in</button>
          </>
        ) : (
          <p role={tooLong ? 'alert' : undefined} className={`mx-auto flex h-[180px] max-w-[240px] items-center justify-center text-sm text-fg/60 md:h-[248px] ${FOCUS}`}>{empty}</p>
        )}
      </section>
    </div>
  )
}
