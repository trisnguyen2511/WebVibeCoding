'use client'
import { useEffect, useState } from 'react'
import { FIELD, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { decrypt, decryptLink, encrypt, fromDecryptHash } from '@/lib/aes'

/**
 * Encrypt or decrypt text with a password, on this device.
 * `initialText` fills the box once (text handed over from another tab); `fromLink` reads it from the address after the #.
 */
export function AesTool({ initialText = '', fromLink = false }: { initialText?: string; fromLink?: boolean }) {
  const [text, setText] = useState(initialText)
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [result, setResult] = useState<{ action: 'encrypt' | 'decrypt'; text: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [opened, setOpened] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const { copied: linkCopied, copy: copyLink } = useCopyToClipboard(2500)
  const ready = !!text.trim() && !!password && !busy

  useEffect(() => {
    if (!fromLink) return
    const code = fromDecryptHash(window.location.hash)
    if (code) { setText(code); setOpened(true) }
  }, [fromLink])

  async function run(action: 'encrypt' | 'decrypt') {
    setBusy(true)
    setResult(null)
    setError('')
    // Let the button show its state first: making the key takes a moment on phones.
    await new Promise((r) => setTimeout(r, 30))
    try {
      setResult({ action, text: await (action === 'encrypt' ? encrypt : decrypt)(text, password) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Có lỗi xảy ra, thử lại nhé')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {opened && <p className="rounded-xl border border-accent/40 bg-accent/15 p-3 text-sm text-fg/80" role="status">Link này mang theo một đoạn văn bản đã mã hoá. Nhập mật khẩu người gửi đã báo cho bạn rồi bấm Giải mã.</p>}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        spellCheck={false}
        placeholder="Nhập văn bản cần mã hoá, hoặc dán đoạn đã mã hoá để giải mã…"
        aria-label="Văn bản"
        className="w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent"
      />
      <div className="flex gap-2">
        <input
          type={visible ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mật khẩu"
          aria-label="Mật khẩu"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={FIELD}
        />
        <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label="Hiện mật khẩu" className={`w-16 shrink-0 ${QUIET}`}>{visible ? 'Ẩn' : 'Hiện'}</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {/* Someone who arrived by a decrypt link came to decrypt: that button leads. */}
        <button type="button" onClick={() => run('encrypt')} disabled={!ready} className={opened ? SECONDARY : PRIMARY}>Mã hoá</button>
        <button type="button" onClick={() => run('decrypt')} disabled={!ready} className={opened ? PRIMARY : SECONDARY}>Giải mã</button>
      </div>
      {busy && <p className="text-xs text-fg/70" role="status">Đang xử lý, chờ một chút…</p>}
      <p className="text-xs text-fg/60">Chạy ngay trên máy bạn, không gửi đi đâu. Quên mật khẩu thì không có cách nào lấy lại nội dung.</p>
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}
      {result && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
            <h2 className="text-xs text-fg/70">{result.action === 'encrypt' ? 'Đã mã hoá' : 'Đã giải mã'}</h2>
            <button type="button" onClick={() => copy(result.text)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
          </div>
          <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm text-fg" data-testid="aes-result">{result.text}</pre>
          {result.action === 'encrypt' && (
            <div className="mt-3 border-t border-border pt-3">
              <button type="button" onClick={() => copyLink(decryptLink(window.location.origin, result.text))} className={`w-full ${SECONDARY}`}>{linkCopied ? '✓ Đã copy link' : 'Copy link giải mã'}</button>
              <p className="mt-2 text-xs text-fg/60">Người nhận mở link là thấy sẵn đoạn mã hoá, chỉ cần nhập mật khẩu. Gửi mật khẩu qua một kênh khác.</p>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
