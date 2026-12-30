'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { CopyLine, FOCUS, PRIMARY, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { addScan, describeScan, formatPlace, placePayload, readScanned, sanitizeScans, type Scan, type Scanned } from '@/lib/qr-code'
import { scanImage, scanVideo } from '@/lib/qr-scan'
import { formatMoney } from '@/lib/split-bill'
import { bankName } from '@/lib/vietqr'

const TITLES: Record<Scanned['kind'], string> = { url: 'Đường link', wifi: 'Mạng Wi-Fi', transfer: 'Chuyển khoản', contact: 'Danh bạ', phone: 'Số điện thoại', sms: 'Tin nhắn SMS', email: 'Email', place: 'Vị trí', event: 'Sự kiện', text: 'Nội dung' }
const SECURITY = { WPA: 'WPA / WPA2 / WPA3', WEP: 'WEP', nopass: 'Không có mật khẩu' }

/** The last codes read, on this device only: a code can hold a Wi-Fi password, so this never goes into the backup file. */
const LS_KEY = 'wv-qr-history'

function readHistory(): Scan[] {
  try { return sanitizeScans(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null')) } catch { return [] }
}

function when(at: number): string {
  if (!at) return ''
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  const day = `${two(d.getDate())}/${two(d.getMonth() + 1)}`
  return `${new Date().toDateString() === d.toDateString() ? 'Hôm nay' : day} ${two(d.getHours())}:${two(d.getMinutes())}`
}

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'Bạn chưa cho phép dùng camera. Mở quyền trong cài đặt trình duyệt, hoặc chọn ảnh có mã.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Máy này không có camera. Hãy chọn ảnh có mã.'
  if (name === 'NotReadableError') return 'Camera đang được app khác dùng.'
  return 'Không mở được camera. Hãy chọn ảnh có mã.'
}

function Result({ text, onAgain }: { text: string; onAgain: () => void }) {
  const found = readScanned(text)
  // Everything scanned is shown as plain text. Only an http(s) address, or a map link built here from two checked numbers, can be opened.
  const link = found.kind === 'url' ? found.url : found.kind === 'place' ? placePayload(found, 'maps') : null
  const whole = found.kind !== 'url' && found.kind !== 'text'
  return (
    <Panel title={TITLES[found.kind]}>
      <div role="status">
        {found.kind === 'url' && (
          <>
            <p className="font-mono text-lg font-semibold text-accent-soft [overflow-wrap:anywhere]">{found.host}</p>
            <p className="mt-1 text-xs text-fg/70">Kiểm tra tên miền trước khi mở: mã dán ở nơi công cộng có thể bị tráo.</p>
          </>
        )}
        {found.kind === 'event' && found.title && <p className="font-display text-lg font-semibold text-fg [overflow-wrap:anywhere]">{found.title}</p>}
        <dl className="mt-2 divide-y divide-border border-y border-border">
          {found.kind === 'wifi' && <>
            <CopyLine label="Tên mạng" value={found.ssid} copyText={found.ssid} />
            <CopyLine label="Mật khẩu" value={found.password || 'Không có'} copyText={found.password || undefined} />
            <CopyLine label="Bảo mật" value={`${SECURITY[found.security]}${found.hidden ? ' · mạng ẩn' : ''}`} />
          </>}
          {found.kind === 'transfer' && <>
            <CopyLine label="Ngân hàng" value={bankName(found.bin) ?? `Mã ${found.bin}`} />
            <CopyLine label="Số tài khoản" value={found.account} copyText={found.account} />
            <CopyLine label="Số tiền" value={found.amount === null ? 'Người chuyển tự nhập' : formatMoney(found.amount)} copyText={found.amount === null ? undefined : String(found.amount)} />
            {found.message && <CopyLine label="Lời nhắn" value={found.message} copyText={found.message} />}
          </>}
          {found.kind === 'contact' && <>
            {found.name && <CopyLine label="Họ tên" value={found.name} copyText={found.name} />}
            {found.phone && <CopyLine label="Điện thoại" value={found.phone} copyText={found.phone} />}
            {found.email && <CopyLine label="Email" value={found.email} copyText={found.email} />}
            {found.org && <CopyLine label="Công ty" value={found.org} />}
          </>}
          {found.kind === 'phone' && <CopyLine label="Số" value={found.phone} copyText={found.phone} />}
          {found.kind === 'sms' && <>
            <CopyLine label="Gửi tới" value={found.phone} copyText={found.phone} />
            {found.message && <CopyLine label="Nội dung" value={found.message} copyText={found.message} />}
          </>}
          {found.kind === 'email' && <>
            <CopyLine label="Gửi tới" value={found.to} copyText={found.to} />
            {found.subject && <CopyLine label="Tiêu đề" value={found.subject} copyText={found.subject} />}
            {found.body && <CopyLine label="Nội dung" value={found.body} copyText={found.body} />}
          </>}
          {found.kind === 'place' && <CopyLine label="Toạ độ" value={formatPlace(found)} copyText={formatPlace(found)} />}
          {found.kind === 'event' && <>
            {found.start && <CopyLine label="Bắt đầu" value={`${found.start}${found.utc ? ' (giờ UTC)' : ''}`} />}
            {found.end && <CopyLine label="Kết thúc" value={`${found.end}${found.utc ? ' (giờ UTC)' : ''}`} />}
            {found.location && <CopyLine label="Địa điểm" value={found.location} copyText={found.location} />}
            {found.note && <CopyLine label="Ghi chú" value={found.note} copyText={found.note} />}
          </>}
          {!whole && <CopyLine label="Toàn bộ" value={text} copyText={text} />}
        </dl>
        {whole && (
          <details className="mt-2 text-xs text-fg/70">
            <summary className={`flex min-h-[40px] cursor-pointer items-center rounded-lg ${FOCUS}`}>Xem nguyên văn trong mã</summary>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-background p-3 font-mono text-xs text-fg/80 [overflow-wrap:anywhere]">{text}</pre>
          </details>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onAgain} className={`flex-1 ${SECONDARY}`}>Quét mã khác</button>
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className={`flex flex-1 items-center justify-center ${PRIMARY}`}>{found.kind === 'place' ? 'Mở bản đồ' : 'Mở link'}</a>}
      </div>
    </Panel>
  )
}

function HistoryRow({ scan, onOpen, onDelete }: { scan: Scan; onOpen: () => void; onDelete: () => void }) {
  const { copied, copy } = useCopyToClipboard()
  const { title, line } = describeScan(scan.text)
  const found = readScanned(scan.text)
  return (
    <li className="flex items-center gap-1 py-1">
      <button type="button" onClick={onOpen} className={`min-h-[48px] min-w-0 flex-1 rounded-lg px-1 text-left hover:bg-overlay/[0.06] ${FOCUS}`}>
        <span className="block truncate font-mono text-sm text-fg">{line}</span>
        <span className="block truncate text-xs text-fg/60">{title}{scan.at ? ` · ${when(scan.at)}` : ''}</span>
      </button>
      {found.kind === 'url' && <a href={found.url} target="_blank" rel="noopener noreferrer" aria-label={`Mở ${found.host}`} className={`flex items-center ${QUIET} shrink-0 text-accent-soft`}>Mở</a>}
      <button type="button" onClick={() => copy(scan.text)} aria-label={`Copy ${line}`} className={`${QUIET} w-14 shrink-0`}>{copied ? '✓' : 'Copy'}</button>
      <button type="button" onClick={onDelete} aria-label={`Xoá ${line}`} className={`${QUIET} w-10 shrink-0 hover:text-red-400`}>✕</button>
    </li>
  )
}

export function Scanner() {
  const [result, setResult] = useState<string | null>(null)
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off')
  const [note, setNote] = useState('')
  // The scanner only appears after a tap on its tab, never in the server's HTML, so storage can be read straight away.
  const [history, setHistory] = useState<Scan[]>(() => (typeof window === 'undefined' ? [] : readHistory()))
  const video = useRef<HTMLVideoElement>(null)
  const stop = useRef<(() => void) | null>(null)
  /** Bumped on every start/stop, so a camera that opens after the person left is closed at once. */
  const turn = useRef(0)

  const keep = useCallback((list: Scan[]) => {
    setHistory(list)
    try {
      if (list.length) localStorage.setItem(LS_KEY, JSON.stringify(list))
      else localStorage.removeItem(LS_KEY)
    } catch { /* storage full or blocked: the list still works until the page closes */ }
  }, [])

  /** A code was just read: show it and put it at the top of the list. */
  const found = useCallback((text: string) => {
    setResult(text)
    keep(addScan(readHistory(), text, Date.now()))
  }, [keep])

  const stopCamera = useCallback(() => {
    turn.current++
    stop.current?.()
    stop.current = null
    setCamera('off')
  }, [])

  useEffect(() => {
    const onHide = () => { if (document.hidden) stopCamera() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); turn.current++; stop.current?.() }
  }, [stopCamera])

  const readImage = useCallback(async (file: Blob) => {
    stopCamera()
    setResult(null)
    setNote('Đang đọc ảnh…')
    try {
      const text = await scanImage(file)
      setNote(text === null ? 'Không thấy mã QR trong ảnh. Thử cắt sát mã hoặc chụp rõ hơn.' : '')
      if (text !== null) found(text)
    } catch {
      setNote('Không đọc được file này. Hãy chọn ảnh PNG, JPG hoặc WebP.')
    }
  }, [stopCamera, found])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (file) void readImage(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [readImage])

  async function startCamera() {
    const mine = ++turn.current
    setNote('')
    setResult(null)
    setCamera('starting')
    try {
      if (!navigator.mediaDevices) throw new Error('no camera API')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
      const close = () => stream.getTracks().forEach((t) => t.stop())
      const el = video.current
      if (mine !== turn.current || !el) return close()
      el.srcObject = stream
      await el.play()
      if (mine !== turn.current) return close()
      const stopScan = scanVideo(el, (text) => { stopCamera(); found(text) })
      stop.current = () => { stopScan(); close(); el.srcObject = null }
      setCamera('on')
    } catch (e) {
      if (mine !== turn.current) return
      stopCamera()
      setNote(cameraError(e))
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      {result !== null && <Result text={result} onAgain={() => { setResult(null); setNote('') }} />}
      <section hidden={result !== null} className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className={`relative mb-4 aspect-square overflow-hidden rounded-xl bg-black ${camera === 'off' ? 'hidden' : ''}`}>
          <video ref={video} playsInline muted className="h-full w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80" />
        </div>
        {camera === 'off' ? (
          <button type="button" onClick={startCamera} className={`w-full ${PRIMARY}`}>Quét bằng camera</button>
        ) : (
          <button type="button" onClick={stopCamera} className={`w-full ${SECONDARY}`}>{camera === 'starting' ? 'Đang mở camera… Huỷ' : 'Tắt camera'}</button>
        )}
        <label className={`mt-2 flex w-full cursor-pointer items-center justify-center focus-within:ring-2 focus-within:ring-accent/70 ${SECONDARY}`}>
          Chọn ảnh có mã QR
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readImage(f) }} />
        </label>
        <p role="status" className="mt-3 text-center text-sm text-fg/70">{note || 'Hoặc dán ảnh chụp màn hình (Ctrl/Cmd+V). Ảnh không rời khỏi máy.'}</p>
      </section>

      {history.length > 0 && (
        <section aria-label="Đã quét gần đây" className="mt-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="mb-1 flex min-h-[28px] items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-fg">Đã quét gần đây</h2>
            <button type="button" onClick={() => keep([])} className={`${QUIET} -mr-2`}>Xoá hết</button>
          </div>
          <ul role="list" className="divide-y divide-border">
            {history.map((scan) => (
              <HistoryRow
                key={scan.text}
                scan={scan}
                onOpen={() => { stopCamera(); setNote(''); setResult(scan.text); window.scrollTo({ top: 0 }) }}
                onDelete={() => keep(history.filter((s) => s.text !== scan.text))}
              />
            ))}
          </ul>
          <p className="mt-2 text-xs text-fg/60">Lưu {history.length} mã gần nhất trên máy này, không gửi đi đâu và không nằm trong file sao lưu.</p>
        </section>
      )}
    </div>
  )
}
