'use client'
import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { StylePanel, pngBlob, useCanvasSize, withLabel } from '@/components/qr-code/style'
import { Chip, FIELD, Field, FOCUS, PRIMARY, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import {
  DENSE_BYTES, MAX_BYTES, byteLength, colorOf, contactPayload, emailPayload, eventPayload, eventProblem, fitLevel, formatPlace, isEmail, missingScheme,
  parsePlace, phonePayload, placePayload, smsPayload, wifiPayload, type QrStyle, type WifiSecurity,
} from '@/lib/qr-code'
import { saveFile } from '@/lib/save-file'
import { formatMoney, parseMoney } from '@/lib/split-bill'
import { BANKS, bankName, isValidAccount, transferMessage, vietQrPayload } from '@/lib/vietqr'

type Kind = 'text' | 'wifi' | 'transfer' | 'contact' | 'phone' | 'sms' | 'email' | 'place' | 'event'
const KINDS: [Kind, string][] = [
  ['text', 'Link / chữ'], ['wifi', 'Wi-Fi'], ['transfer', 'Chuyển khoản'], ['contact', 'Danh bạ'],
  ['phone', 'Gọi điện'], ['sms', 'SMS'], ['email', 'Email'], ['place', 'Vị trí'], ['event', 'Sự kiện'],
]
const FILE: Record<Kind, string> = { text: 'link', wifi: 'wifi', transfer: 'chuyen-khoan', contact: 'danh-ba', phone: 'goi-dien', sms: 'sms', email: 'email', place: 'vi-tri', event: 'su-kien' }
const EMPTY: Record<Kind, string> = {
  text: 'Nhập nội dung để tạo mã.',
  wifi: 'Nhập tên mạng và mật khẩu.',
  transfer: 'Chọn ngân hàng và nhập số tài khoản.',
  contact: 'Nhập tên, kèm số điện thoại hoặc email.',
  phone: 'Nhập số điện thoại.',
  sms: 'Nhập số điện thoại nhận tin.',
  email: 'Nhập địa chỉ email nhận thư.',
  place: 'Dán toạ độ hoặc link Google Maps.',
  event: 'Nhập tên sự kiện và ngày bắt đầu.',
}
const LABEL_HINT: Record<Kind, string> = {
  text: 'VD: Thực đơn quán', wifi: 'VD: Wi-Fi nhà Bình', transfer: 'VD: Nguyễn Văn A · Vietcombank', contact: 'VD: Nguyễn Văn A',
  phone: 'VD: Gọi đặt bàn', sms: 'VD: Nhắn để đặt hàng', email: 'VD: Góp ý cho quán', place: 'VD: Nhà hàng Hoa Sen', event: 'VD: Tất niên 31/12',
}
const WRONG = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const AREA = `${FIELD} resize-y py-3`

/** Only the receiving account is remembered: it is the one thing people reuse, and it is not a secret. */
const LS_KEY = 'wv-qr-account'

export function Maker({ style, onStyle }: { style: QrStyle; onStyle: (s: QrStyle) => void }) {
  const [kind, setKind] = useState<Kind>('text')
  const [text, setText] = useState('')
  const [wifi, setWifi] = useState({ ssid: '', password: '', security: 'WPA' as WifiSecurity, hidden: false })
  const [bank, setBank] = useState({ bin: '', account: '' })
  const [pay, setPay] = useState({ amount: '', message: '' })
  const [contact, setContact] = useState({ name: '', phone: '', email: '', org: '' })
  const [phone, setPhone] = useState('')
  const [sms, setSms] = useState({ phone: '', message: '' })
  const [email, setEmail] = useState({ to: '', subject: '', body: '' })
  const [place, setPlace] = useState({ text: '', as: 'maps' as 'maps' | 'geo', note: '' })
  const [event, setEvent] = useState({ title: '', start: '', end: '', allDay: false, location: '', note: '' })
  const [label, setLabel] = useState('')
  const [tuning, setTuning] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const vector = useRef<SVGSVGElement>(null)
  const canvasSize = useCanvasSize(style.size)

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

  const point = parsePlace(place.text)
  const eventIssue = eventProblem(event)

  const payload =
    kind === 'text' ? text.trim() || null
    : kind === 'wifi' ? wifiPayload(wifi)
    : kind === 'contact' ? contactPayload(contact)
    : kind === 'phone' ? phonePayload(phone)
    : kind === 'sms' ? smsPayload(sms)
    : kind === 'email' ? emailPayload(email)
    : kind === 'place' ? placePayload(point, place.as)
    : kind === 'event' ? eventPayload(event)
    : amount === null ? null : vietQrPayload({ bin: bank.bin, account, amount, message: pay.message })

  const bytes = payload ? byteLength(payload) : 0
  const tooLong = bytes > MAX_BYTES
  const shown = payload && !tooLong ? payload : null
  // Thinner error correction keeps long texts readable; short ones survive a crease or a logo.
  const level = fitLevel(style.level, bytes) ?? 'L'
  const color = colorOf(style)
  const margin = style.margin ? 3 : 0

  useEffect(() => {
    if (!bank.bin || !isValidAccount(account)) return
    try { localStorage.setItem(LS_KEY, JSON.stringify({ bin: bank.bin, account })) } catch { /* storage full or blocked */ }
  }, [bank.bin, account])

  const fileName = `qr-${FILE[kind]}`

  const savePng = async () => {
    if (!canvas.current) return
    const blob = await pngBlob(withLabel(canvas.current, color, label))
    if (blob) void saveFile(new File([blob], `${fileName}.png`, { type: 'image/png' }))
  }

  const saveSvg = () => {
    if (!vector.current) return
    const svg = new XMLSerializer().serializeToString(vector.current)
    void saveFile(new File([svg], `${fileName}.svg`, { type: 'image/svg+xml' }))
  }

  const locate = () => {
    if (!navigator.geolocation) { setPlace((p) => ({ ...p, note: 'Trình duyệt này không cho biết vị trí.' })); return }
    setPlace((p) => ({ ...p, note: 'Đang tìm vị trí…' }))
    navigator.geolocation.getCurrentPosition(
      (at) => setPlace((p) => ({ ...p, text: formatPlace({ lat: at.coords.latitude, lng: at.coords.longitude }), note: '' })),
      (e) => setPlace((p) => ({ ...p, note: e.code === e.PERMISSION_DENIED ? 'Bạn chưa cho phép xem vị trí. Hãy dán toạ độ từ app bản đồ.' : 'Chưa lấy được vị trí. Hãy dán toạ độ từ app bản đồ.' })),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  /** A whole-day event has dates, a timed one has date and hour: what was typed is carried over. */
  const setAllDay = (allDay: boolean) => {
    const turn = (v: string) => (!v ? '' : allDay ? v.slice(0, 10) : v.length === 10 ? `${v}T09:00` : v)
    setEvent({ ...event, allDay, start: turn(event.start), end: allDay ? turn(event.end) : '' })
  }

  const empty = tooLong ? 'Nội dung quá dài cho một mã QR.' : EMPTY[kind]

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
            <Field label="Số tài khoản" hint={badAccount ? <span role="alert" className={WRONG}>Số tài khoản gồm 4–19 chữ hoặc số.</span> : undefined}>
              <input value={bank.account} onChange={(e) => setBank({ ...bank, account: e.target.value })} autoComplete="off" autoCapitalize="none" className={`${FIELD} font-mono`} />
            </Field>
            <Field
              label="Số tiền (bỏ trống để người chuyển tự nhập)"
              hint={amount === null ? <span role="alert" className={WRONG}>Chưa đọc được số tiền. Ví dụ: 50k, 1tr2, 250.000</span> : amount ? <span className="font-mono text-accent-soft">{formatMoney(amount)}</span> : undefined}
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

        {kind === 'phone' && (
          <Field label="Số điện thoại" hint="Quét là máy mở sẵn màn hình gọi số này.">
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} placeholder="0901 234 567" autoComplete="off" className={`${FIELD} font-mono`} />
          </Field>
        )}

        {kind === 'sms' && (
          <div className="space-y-3">
            <Field label="Gửi tới số">
              <input type="tel" value={sms.phone} onChange={(e) => setSms({ ...sms, phone: e.target.value })} maxLength={20} placeholder="0901 234 567" autoComplete="off" className={`${FIELD} font-mono`} />
            </Field>
            <Field label="Nội dung soạn sẵn (không bắt buộc)" hint="Người quét vẫn sửa được trước khi bấm gửi.">
              <textarea value={sms.message} onChange={(e) => setSms({ ...sms, message: e.target.value })} rows={3} maxLength={300} className={AREA} />
            </Field>
          </div>
        )}

        {kind === 'email' && (
          <div className="space-y-3">
            <Field label="Gửi tới" hint={email.to.trim() && !isEmail(email.to.trim()) ? <span role="alert" className={WRONG}>Địa chỉ email chưa đúng. Ví dụ: ten@congty.vn</span> : undefined}>
              <input type="email" value={email.to} onChange={(e) => setEmail({ ...email, to: e.target.value })} maxLength={100} placeholder="ten@congty.vn" autoCapitalize="none" autoComplete="off" className={FIELD} />
            </Field>
            <Field label="Tiêu đề (không bắt buộc)">
              <input value={email.subject} onChange={(e) => setEmail({ ...email, subject: e.target.value })} maxLength={120} className={FIELD} />
            </Field>
            <Field label="Nội dung soạn sẵn (không bắt buộc)">
              <textarea value={email.body} onChange={(e) => setEmail({ ...email, body: e.target.value })} rows={4} maxLength={600} className={AREA} />
            </Field>
          </div>
        )}

        {kind === 'place' && (
          <div className="space-y-3">
            <Field
              label="Toạ độ hoặc link Google Maps"
              hint={
                place.note ? <span role="status">{place.note}</span>
                : point ? <>Điểm sẽ mở: <span className="font-mono text-accent-soft">{formatPlace(point)}</span></>
                : place.text.trim() ? <span role="alert" className={WRONG}>Chưa thấy toạ độ. Trong Google Maps, giữ ngón tay lên điểm cần chọn rồi copy dãy số, ví dụ 10.7769, 106.7009</span>
                : 'Trong Google Maps: giữ ngón tay lên một điểm rồi copy dãy số hiện ra.'
              }
            >
              <input value={place.text} onChange={(e) => setPlace({ ...place, text: e.target.value, note: '' })} maxLength={2000} placeholder="10.7769, 106.7009" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${FIELD} font-mono`} />
            </Field>
            <button type="button" onClick={locate} className={`w-full ${SECONDARY}`}>📍 Dùng vị trí hiện tại của tôi</button>
            <div>
              <span className="mb-1.5 block text-xs text-fg/70">Khi quét sẽ mở</span>
              <Switch label="Khi quét sẽ mở" value={place.as} options={[['maps', 'Google Maps'], ['geo', 'App bản đồ của máy']]} onChange={(as) => setPlace({ ...place, as })} />
              <p className="mt-1.5 text-xs text-fg/60">{place.as === 'maps' ? 'Là một đường link — iPhone lẫn Android đều mở được.' : 'Mã ngắn hơn, mở app bản đồ mặc định trên Android. Camera iPhone không đọc loại này.'}</p>
            </div>
          </div>
        )}

        {kind === 'event' && (
          <div className="space-y-3">
            <Field label="Tên sự kiện"><input value={event.title} onChange={(e) => setEvent({ ...event, title: e.target.value })} maxLength={100} placeholder="Tất niên lớp 12A" className={FIELD} /></Field>
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-fg/80">
              <input type="checkbox" checked={event.allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-5 w-5 accent-accent" />
              Cả ngày
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Bắt đầu">
                <input type={event.allDay ? 'date' : 'datetime-local'} value={event.start} onChange={(e) => setEvent({ ...event, start: e.target.value })} className={`${FIELD} min-w-0 font-mono [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]`} />
              </Field>
              <Field label={event.allDay ? 'Đến hết ngày (không bắt buộc)' : 'Kết thúc (bỏ trống = 1 giờ)'}>
                <input type={event.allDay ? 'date' : 'datetime-local'} value={event.end} min={event.start || undefined} onChange={(e) => setEvent({ ...event, end: e.target.value })} className={`${FIELD} min-w-0 font-mono [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]`} />
              </Field>
            </div>
            {eventIssue && event.title.trim() && event.start && <p role="alert" className={`text-xs ${WRONG}`}>{eventIssue}</p>}
            <Field label="Địa điểm (không bắt buộc)"><input value={event.location} onChange={(e) => setEvent({ ...event, location: e.target.value })} maxLength={120} className={FIELD} /></Field>
            <Field label="Ghi chú (không bắt buộc)" hint="Giờ được ghi theo đồng hồ của người quét — 19:00 là 19:00 trên máy họ.">
              <textarea value={event.note} onChange={(e) => setEvent({ ...event, note: e.target.value })} rows={3} maxLength={400} className={AREA} />
            </Field>
          </div>
        )}

        {shown && (
          <div className="mt-4 border-t border-border pt-3">
            <p className="mb-1.5 flex items-baseline justify-between gap-3 text-xs text-fg/70">
              Nội dung nằm trong mã
              <span className="font-mono text-fg/60">{bytes} byte</span>
            </p>
            <pre data-testid="qr-payload" className="max-h-36 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-fg/80 [overflow-wrap:anywhere]">{shown}</pre>
          </div>
        )}
      </section>

      <section aria-label="Mã QR" className="rounded-2xl border border-border bg-surface p-4 text-center sm:p-5 md:sticky md:top-20">
        {shown ? (
          <>
            <div className="mx-auto w-fit max-w-full rounded-2xl p-1" style={{ backgroundColor: color.bg }}>
              <QRCodeCanvas ref={canvas} value={shown} size={canvasSize} marginSize={margin} level={level} bgColor={color.bg} fgColor={color.fg} style={{ width: 240, height: 240, maxWidth: '100%' }} role="img" aria-label="Mã QR vừa tạo" />
              <div hidden><QRCodeSVG ref={vector} value={shown} size={1024} marginSize={margin} level={level} bgColor={color.bg} fgColor={color.fg} /></div>
              {label.trim() && <p className="mx-auto max-w-[240px] truncate px-2 pb-1.5 text-sm font-semibold" style={{ color: color.fg }}>{label.trim()}</p>}
            </div>
            {bytes > DENSE_BYTES && <p className="mt-3 text-xs text-fg/70">Nội dung dài nên mã khá dày, nên in to hoặc rút gọn.</p>}
            {kind === 'transfer' && <p className="mt-3 text-xs text-fg/70">Quét thử bằng app ngân hàng và kiểm tra tên người nhận trước khi gửi mã đi.</p>}
            <button type="button" onClick={savePng} className={`mt-4 w-full ${PRIMARY}`}>Lưu ảnh PNG</button>
            <button type="button" onClick={saveSvg} className={`mt-2 w-full ${SECONDARY}`}>Lưu SVG để in</button>
          </>
        ) : (
          <p role={tooLong ? 'alert' : undefined} className={`mx-auto flex h-[180px] max-w-[240px] items-center justify-center text-sm text-fg/60 md:h-[248px] ${FOCUS}`}>{empty}</p>
        )}

        <div className="mt-4 border-t border-border pt-2 text-left">
          <button type="button" onClick={() => setTuning((v) => !v)} aria-expanded={tuning} className={`flex w-full items-center justify-between gap-2 ${QUIET} -mx-1 text-sm`}>
            <span className="shrink-0 whitespace-nowrap">🎨 Tuỳ chỉnh mã</span>
            <span className="min-w-0 truncate font-mono text-xs text-fg/60">{colorOf(style).name} {tuning ? '▴' : '▾'}</span>
          </button>
          {tuning && (
            <div className="mt-3 space-y-4">
              <Field label="Dòng chữ dưới mã (không bắt buộc)" hint="Có trong ảnh PNG, để người nhận biết mã này là gì.">
                <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder={LABEL_HINT[kind]} className={FIELD} />
              </Field>
              <StylePanel style={style} onChange={onStyle} level={shown ? level : null} />
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
