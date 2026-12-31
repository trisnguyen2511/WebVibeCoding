'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chip, FIELD, FOCUS, Field, SECONDARY, Switch } from '@/components/tool-ui'
import { SAMPLE_KEY, SignParamsPanel, type SignOutput } from '@/components/hash/sign-params-panel'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  DIGEST_FORMATS, HASH_ALGORITHMS, HMAC_ALGORITHMS, KEY_FORMATS, hashAll, hmacAll, matchHash, readKey, writeDigest,
  type DigestFormat, type HashSet, type HmacSet, type KeyFormat,
} from '@/lib/hash'
import { SIGN_ALGORITHMS, matchSignature } from '@/lib/sign-params'

const MAX_FILE_MB = 200
const AREA = 'block w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const OK = 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700'
const NAME: Record<string, string> = { md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512', crc32: 'CRC-32' }
const FORMAT_NAME: Record<DigestFormat, string> = { hex: 'hex', HEX: 'HEX (chữ hoa)', base64: 'Base64' }
const MODES = [['hash', 'Hash'], ['hmac', 'HMAC (có khoá)'], ['sign', 'Ký tham số']] as const
type Mode = (typeof MODES)[number][0]

export default function HashPage() {
  const [mode, setMode] = useState<Mode>('hash')
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [keyText, setKeyText] = useState('')
  const [keyFormat, setKeyFormat] = useState<KeyFormat>('text')
  const [keyShown, setKeyShown] = useState(false)
  const [format, setFormat] = useState<DigestFormat>('hex')
  const [digests, setDigests] = useState<HashSet | HmacSet | null>(null)
  const [expected, setExpected] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // "Ký tham số": the string built from the pasted parameters, and the signature they came with.
  const [signed, setSigned] = useState<SignOutput>({ raw: '', signature: null })
  const onSigned = useCallback((out: SignOutput) => setSigned(out), [])
  const useSampleKey = useCallback(() => { setKeyText(SAMPLE_KEY); setKeyFormat('text') }, [])

  const keyed = mode !== 'hash'
  const key = keyed && keyText ? readKey(keyText, keyFormat) : null
  const keyBad = keyed && keyText !== '' && key === null
  // An HMAC of an empty message is real and useful to check; a plain hash of nothing is not worth showing.
  const ready = mode === 'sign' ? !!key && key.length > 0 && signed.raw !== '' : mode === 'hmac' ? !!key && key.length > 0 : !!file || text !== ''

  // Recomputes as you type; a newer input always wins over a slower older one.
  useEffect(() => {
    let stale = false
    setError(null)
    if (!ready) {
      setDigests(null)
      setBusy(false)
      return
    }
    setBusy(true)
    const secret = mode !== 'hash' ? readKey(keyText, keyFormat) : null
    ;(mode === 'sign' ? Promise.resolve(new TextEncoder().encode(signed.raw)) : file ? file.arrayBuffer().then((b) => new Uint8Array(b)) : Promise.resolve(new TextEncoder().encode(text)))
      .then((data): Promise<HashSet | HmacSet> => (secret ? hmacAll(secret, data) : hashAll(data)))
      .then((h) => { if (!stale) setDigests(h) })
      .catch((e: unknown) => {
        if (stale) return
        setDigests(null)
        setError(e instanceof Error ? e.message : 'Không tính được hash')
      })
      .finally(() => { if (!stale) setBusy(false) })
    return () => { stale = true }
  }, [text, file, mode, keyText, keyFormat, ready, signed.raw])

  const pickFile = (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`File quá lớn, tối đa ${MAX_FILE_MB} MB`)
      return
    }
    setFile(f)
  }

  const algorithms: readonly string[] = mode === 'sign' ? SIGN_ALGORITHMS : mode === 'hmac' ? HMAC_ALGORITHMS : HASH_ALGORITHMS
  const shown = digests as Record<string, string> | null
  // A signature that came inside the pasted data is compared by itself; otherwise the field below is used.
  const carried = mode === 'sign' ? signed.signature : null
  const wanted = carried ? carried.value : expected
  const match = shown && wanted.trim() ? matchHash(shown, wanted) : null
  const found = mode === 'sign' && shown && wanted.trim() ? matchSignature(shown, wanted) : null
  const signVerdict = mode === 'sign' && shown && wanted.trim()
    ? { ok: !!found, text: found ? `✓ Khớp HMAC-${NAME[found.algorithm].replace('-', '')}, dạng ${FORMAT_NAME[found.format]}` : '✕ Chưa khớp chữ ký. Thử đổi thứ tự, cách viết giá trị hoặc kiểm tra lại khoá.' }
    : null
  const bytes = file ? file.size : new TextEncoder().encode(text).length
  // The classic reason two sides disagree on a signature.
  const trailing = !file && /\s$/.test(text)

  return (
    <ToolShell name="Hash Generator" icon="#" description="MD5, SHA, CRC-32, HMAC và ký tham số cho chữ và file">
      <div className="mx-auto max-w-2xl space-y-4">
        <Switch label="Kiểu tính" value={mode} options={MODES} onChange={setMode} />

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files[0]) }}
          className={`rounded-xl ${dragging ? 'ring-2 ring-accent' : ''} ${mode === 'sign' ? 'hidden' : ''}`}
        >
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm text-fg">{file.name}</p>
                <p className="mt-0.5 font-mono text-xs text-fg/60">{file.size.toLocaleString('vi-VN')} byte</p>
              </div>
              <button type="button" onClick={() => setFile(null)} className={`${SECONDARY} shrink-0`}>Bỏ file</button>
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={mode === 'hmac' ? 'Chuỗi cần ký, ví dụ accessKey=...&amount=50000&orderId=...' : 'Gõ hoặc dán nội dung cần băm'}
              aria-label={mode === 'hmac' ? 'Nội dung cần ký' : 'Nội dung cần băm'}
              rows={4}
              spellCheck={false}
              autoCapitalize="none"
              className={AREA}
            />
          )}
        </div>
        <div className={`${mode === 'sign' ? 'hidden' : 'flex'} flex-wrap items-center gap-x-3 gap-y-2`}>
          <input ref={fileRef} type="file" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = '' }} />
          <button type="button" onClick={() => fileRef.current?.click()} className={SECONDARY}>Chọn file</button>
          <p className="min-w-0 flex-1 text-xs text-fg/60">
            hoặc kéo thả vào ô trên. Tính ngay trên máy bạn, không gửi đi đâu.
            {!file && text !== '' && <span className="font-mono"> {bytes.toLocaleString('vi-VN')} byte UTF-8.</span>}
          </p>
        </div>
        {trailing && mode !== 'sign' && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-amber-400 [[data-theme=light]_&]:text-amber-700">
            <span>⚠ Cuối nội dung có dấu cách hoặc xuống dòng, nó cũng được tính vào hash.</span>
            <button type="button" onClick={() => setText(text.replace(/\s+$/, ''))} className={`min-h-[36px] rounded-lg border border-current px-2.5 font-medium ${FOCUS}`}>Bỏ đi</button>
          </p>
        )}

        {/* Kept mounted so the pasted data survives a look at the other modes. */}
        <div className={mode === 'sign' ? '' : 'hidden'}>
          <SignParamsPanel onChange={onSigned} onSample={useSampleKey} verdict={signVerdict} />
        </div>

        {keyed && (
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <Field label="Khoá bí mật" hint={keyBad ? <span role="alert" className={ERROR}>{keyFormat === 'hex' ? 'Khoá hex phải gồm các cặp 0-9, a-f' : 'Khoá này không phải Base64 hợp lệ'}</span> : 'Khoá chỉ nằm trong trang này, tải lại là mất.'}>
              <span className="flex gap-2">
                <input
                  type={keyShown ? 'text' : 'password'}
                  value={keyText}
                  onChange={(e) => setKeyText(e.target.value)}
                  aria-label="Khoá bí mật"
                  aria-invalid={keyBad}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`${FIELD} min-w-0 flex-1 font-mono`}
                />
                <button type="button" onClick={() => setKeyShown(!keyShown)} aria-pressed={keyShown} className={`min-h-[44px] w-16 shrink-0 rounded-xl border border-border bg-background text-xs text-fg/80 transition-colors hover:border-accent/50 ${FOCUS}`}>{keyShown ? 'Ẩn' : 'Hiện'}</button>
              </span>
            </Field>
            <div role="group" aria-label="Khoá được viết dạng" className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-fg/70">Khoá viết dạng</span>
              {KEY_FORMATS.map(([id, label]) => <Chip key={id} on={keyFormat === id} onClick={() => setKeyFormat(id)}>{label}</Chip>)}
            </div>
          </section>
        )}

        {error && <div role="alert" className={`rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm ${ERROR}`}>{error}</div>}

        <Switch label="Viết kết quả dạng" value={format} options={DIGEST_FORMATS} onChange={setFormat} />

        <div aria-busy={busy} className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {algorithms.map((alg) => (
            <DigestRow key={alg} label={`${keyed ? 'HMAC-' : ''}${NAME[alg]}`} value={shown?.[alg] ? writeDigest(shown[alg], format) : null} matched={match === alg} />
          ))}
        </div>

        {shown && (
          <div>
            {carried && (
              <p className="text-xs leading-relaxed text-fg/60" data-testid="sign-carried">
                Đối chiếu với trường <span className="font-mono text-fg/80">{carried.key}</span> trong dữ liệu: <span className="break-all font-mono text-fg/80">{carried.value}</span>
              </p>
            )}
            <input
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder={keyed ? 'Dán chữ ký bên kia gửi để đối chiếu' : 'Dán checksum cần đối chiếu'}
              aria-label="Giá trị cần đối chiếu"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={`${FIELD} bg-surface font-mono ${carried ? 'hidden' : ''}`}
            />
            {wanted.trim() && mode === 'sign' && (
              <p role="status" data-testid="sign-verdict" className={`mt-2 text-sm leading-relaxed ${found ? OK : ERROR}`}>
                {found && signVerdict
                  ? signVerdict.text
                  : '✕ Không khớp thuật toán nào. Ba chỗ hay sai nhất: thứ tự tham số, cách mã hoá giá trị, khoá bí mật.'}
              </p>
            )}
            {expected.trim() && mode !== 'sign' && (
              <p role="status" className={`mt-2 text-sm ${match ? OK : ERROR}`}>
                {match ? `✓ Khớp ${mode === 'hmac' ? 'HMAC-' : ''}${NAME[match]}` : `✕ Không khớp dòng nào ở trên${mode === 'hmac' ? '. Kiểm tra lại khoá, thứ tự tham số và dấu xuống dòng' : ''}`}
              </p>
            )}
          </div>
        )}
        {mode === 'sign' && !shown && !error && (
          <p className="text-sm text-fg/60">{signed.raw ? 'Nhập khoá bí mật để ký chuỗi ở trên.' : 'Dán dữ liệu rồi nhập khoá bí mật: chuỗi ký hiện ra từng bước, chữ ký có sẵn trong dữ liệu được đối chiếu luôn.'}</p>
        )}
        {mode === 'hmac' && !shown && !error && (
          <p className="text-sm text-fg/60">Nhập khoá bí mật để ký. Đây là cách các cổng thanh toán và webhook kiểm tra chữ ký: cùng chuỗi, cùng khoá thì ra cùng kết quả.</p>
        )}
      </div>
    </ToolShell>
  )
}

function DigestRow({ label, value, matched }: { label: string; value: string | null; matched: boolean }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className={`flex items-center gap-3 py-2.5 pl-4 pr-2 ${matched ? 'bg-emerald-500/10' : ''}`}>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs text-fg/60">{label}</p>
        <p className={`mt-0.5 break-all font-mono text-[13px] leading-5 ${value ? 'text-fg' : 'text-fg/30'}`}>{value ?? '—'}</p>
      </div>
      <button
        type="button"
        disabled={!value}
        onClick={() => value && copy(value)}
        aria-label={`Copy ${label}`}
        className={`min-h-[40px] w-16 shrink-0 rounded-lg text-xs text-fg/70 transition-colors hover:text-accent-soft disabled:opacity-0 ${FOCUS}`}
      >
        {copied ? '✓' : 'Copy'}
      </button>
    </div>
  )
}
