'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CopyLine, PRIMARY, Panel, SECONDARY } from '@/components/tool-ui'
import { readScanned, type Scanned } from '@/lib/qr-code'
import { scanImage, scanVideo } from '@/lib/qr-scan'
import { formatMoney } from '@/lib/split-bill'
import { bankName } from '@/lib/vietqr'

const TITLES: Record<Scanned['kind'], string> = { url: 'Đường link', wifi: 'Mạng Wi-Fi', transfer: 'Chuyển khoản', contact: 'Danh bạ', text: 'Nội dung' }

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'Bạn chưa cho phép dùng camera. Mở quyền trong cài đặt trình duyệt, hoặc chọn ảnh có mã.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Máy này không có camera. Hãy chọn ảnh có mã.'
  if (name === 'NotReadableError') return 'Camera đang được app khác dùng.'
  return 'Không mở được camera. Hãy chọn ảnh có mã.'
}

function Result({ text, onAgain }: { text: string; onAgain: () => void }) {
  const found = readScanned(text)
  return (
    <Panel title={TITLES[found.kind]}>
      <div role="status">
        {found.kind === 'url' && (
          <>
            <p className="font-mono text-lg font-semibold text-accent-soft [overflow-wrap:anywhere]">{found.host}</p>
            <p className="mt-1 text-xs text-fg/70">Kiểm tra tên miền trước khi mở: mã dán ở nơi công cộng có thể bị tráo.</p>
          </>
        )}
        <dl className="mt-2 divide-y divide-border border-y border-border">
          {found.kind === 'wifi' && <>
            <CopyLine label="Tên mạng" value={found.ssid} copyText={found.ssid} />
            <CopyLine label="Mật khẩu" value={found.password || 'Không có'} copyText={found.password || undefined} />
          </>}
          {found.kind === 'transfer' && <>
            <CopyLine label="Ngân hàng" value={bankName(found.bin) ?? `Mã ${found.bin}`} />
            <CopyLine label="Số tài khoản" value={found.account} copyText={found.account} />
            <CopyLine label="Số tiền" value={found.amount === null ? 'Người chuyển tự nhập' : formatMoney(found.amount)} />
            {found.message && <CopyLine label="Lời nhắn" value={found.message} copyText={found.message} />}
          </>}
          {found.kind === 'contact' && <>
            {found.name && <CopyLine label="Họ tên" value={found.name} copyText={found.name} />}
            {found.phone && <CopyLine label="Điện thoại" value={found.phone} copyText={found.phone} />}
            {found.email && <CopyLine label="Email" value={found.email} copyText={found.email} />}
            {found.org && <CopyLine label="Công ty" value={found.org} />}
          </>}
          {(found.kind === 'url' || found.kind === 'text') && <CopyLine label="Toàn bộ" value={text} copyText={text} />}
        </dl>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onAgain} className={`flex-1 ${SECONDARY}`}>Quét mã khác</button>
        {found.kind === 'url' && <a href={found.url} target="_blank" rel="noopener noreferrer" className={`flex flex-1 items-center justify-center ${PRIMARY}`}>Mở link</a>}
      </div>
    </Panel>
  )
}

export function Scanner() {
  const [result, setResult] = useState<string | null>(null)
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off')
  const [note, setNote] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const stop = useRef<(() => void) | null>(null)
  /** Bumped on every start/stop, so a camera that opens after the person left is closed at once. */
  const turn = useRef(0)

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
      setResult(text)
    } catch {
      setNote('Không đọc được file này. Hãy chọn ảnh PNG, JPG hoặc WebP.')
    }
  }, [stopCamera])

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
      const stopScan = scanVideo(el, (text) => { stopCamera(); setResult(text) })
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
    </div>
  )
}
