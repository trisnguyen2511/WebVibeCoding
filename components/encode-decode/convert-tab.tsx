'use client'
import { useMemo } from 'react'
import { Chip, FOCUS, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { CODECS, binaryPreview, convert, detect, textInfo, type CodecId, type Guess, type Mode } from '@/lib/codecs'

const MODES = [['encode', 'Mã hoá'], ['decode', 'Giải mã']] as const
const NAMES: Record<CodecId, string> = { base64: 'Base64', base64url: 'Base64URL', url: 'URL-encode', hex: 'Hex', html: 'HTML', unicode: 'Unicode' }
const HINTS: Record<CodecId, Record<Mode, string>> = {
  base64: { encode: 'Nhập chữ để đổi sang Base64…', decode: 'Dán Base64 (hoặc Base64URL) để đọc…' },
  base64url: { encode: 'Nhập chữ để đổi sang Base64URL, dạng dùng trong link và JWT…', decode: 'Dán Base64URL (hoặc Base64) để đọc…' },
  url: { encode: 'Nhập chữ để đưa vào link: dấu cách thành %20…', decode: 'Dán chuỗi có %20, %C4%91… để đọc' },
  hex: { encode: 'Nhập chữ để xem từng byte dạng hex…', decode: 'Dán hex: 48656c6c6f, 48 65 6c hoặc 0x48…' },
  html: { encode: 'Nhập chữ để đổi < > & " thành &lt; &gt; &amp; &quot;…', decode: 'Dán chữ có &amp; &lt; &#7871;… để đọc' },
  unicode: { encode: 'Nhập chữ có dấu để đổi thành \\u1ebf…', decode: 'Dán chữ có \\u1ebf, \\u{1F600}, \\xe0… để đọc' },
}

/** Browsers lay out one enormous wrapped paragraph very slowly, so only the start of a huge result is drawn. Copy still takes all of it. */
const MAX_SHOWN = 20_000

const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const size = (text: string) => { const i = textInfo(text); return `${i.chars.toLocaleString('vi-VN')} ký tự · ${i.bytes.toLocaleString('vi-VN')} byte` }

export interface ConvertState { codec: CodecId; mode: Mode; input: string }

/** Two-way text converter: the result follows the input as you type, and a pasted string is recognised. */
export function ConvertTab({ state, onChange, onGuess }: { state: ConvertState; onChange: (s: ConvertState) => void; onGuess: (g: Guess, input: string) => void }) {
  const { codec, mode, input } = state
  const { copied, copy } = useCopyToClipboard()

  const { output, error } = useMemo(() => convert(codec, mode, input), [codec, mode, input])
  const bytes = useMemo(() => (mode === 'decode' && error ? binaryPreview(codec, input) : null), [codec, mode, input, error])
  const guess = useMemo(() => detect(input), [input])
  // Nothing to suggest when the input is already being decoded the way it looks.
  const sameFamily = (a: string, b: string) => a === b || (a.startsWith('base64') && b.startsWith('base64'))
  const suggestion = guess && !(mode === 'decode' && sameFamily(guess.kind, codec)) ? guess : null

  // Feed the result back in, the other way round.
  const swap = () => onChange({ codec, mode: mode === 'encode' ? 'decode' : 'encode', input: output || input })

  async function paste() {
    try { onChange({ ...state, input: await navigator.clipboard.readText() }) } catch { document.getElementById('codec-input')?.focus() /* no permission: the cursor goes to the box so a normal paste works */ }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Kiểu mã">
        {CODECS.map(([id]) => <Chip key={id} on={codec === id} onClick={() => onChange({ ...state, codec: id })}>{NAMES[id]}</Chip>)}
      </div>
      <Switch label="Chiều" value={mode} options={MODES} onChange={(m) => onChange({ ...state, mode: m })} />

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
          <label htmlFor="codec-input" className="font-display text-base font-semibold text-fg">{mode === 'encode' ? 'Văn bản gốc' : 'Chuỗi đã mã hoá'}</label>
          <div className="-mr-2 flex">
            <button type="button" onClick={paste} className={QUIET}>Dán</button>
            <button type="button" onClick={() => onChange({ ...state, input: '' })} disabled={!input} className={`${QUIET} disabled:opacity-40`}>Xoá</button>
          </div>
        </div>
        <textarea id="codec-input" value={input} onChange={(e) => onChange({ ...state, input: e.target.value })} rows={5} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder={HINTS[codec][mode]} className={AREA} />
        <p className="mt-1.5 font-mono text-xs text-fg/60" data-testid="input-size">{size(input)}</p>

        {suggestion && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-accent/40 bg-accent/15 py-1.5 pl-3.5 pr-1.5" role="status" data-testid="suggestion">
            <p className="min-w-0 py-1.5 text-sm text-fg/80">Trông giống <strong className="font-semibold text-fg">{suggestion.label}</strong></p>
            <button type="button" onClick={() => onGuess(suggestion, input)} className={`min-h-[40px] shrink-0 rounded-lg bg-accent px-3.5 text-sm font-semibold text-white transition-colors hover:bg-accent/85 ${FOCUS}`}>
              {suggestion.kind === 'jwt' ? 'Đọc JWT' : suggestion.kind === 'link' ? 'Tách tham số' : suggestion.kind === 'aes' ? 'Mở tab AES' : 'Giải mã'}
            </button>
          </div>
        )}
      </section>

      <button type="button" onClick={swap} disabled={!input} className={`w-full ${SECONDARY}`}>⇅ Đổi chiều: lấy kết quả làm đầu vào</button>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm leading-relaxed text-red-400 [[data-theme=light]_&]:text-red-700">
          {error}
          {bytes && (
            <>
              <span className="mt-2 block text-xs opacity-80">Các byte bên trong, dạng hex:</span>
              <code className="mt-1 block max-h-32 overflow-y-auto break-all font-mono text-xs text-fg/80" data-testid="binary">{bytes}</code>
            </>
          )}
        </div>
      )}

      {output !== '' && (
        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-fg">{mode === 'encode' ? `Đã đổi sang ${NAMES[codec]}` : 'Đọc được'}</h2>
            <button type="button" onClick={() => copy(output)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
          </div>
          <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg [overflow-wrap:anywhere]" data-testid="output">{output.length > MAX_SHOWN ? output.slice(0, MAX_SHOWN) : output}</pre>
          <p className="mt-1.5 font-mono text-xs text-fg/60">{size(output)}</p>
          {output.length > MAX_SHOWN && <p className="mt-1 text-xs text-fg/60" data-testid="output-cut">Kết quả dài nên chỉ hiện {MAX_SHOWN.toLocaleString('vi-VN')} ký tự đầu. Bấm Copy vẫn lấy đủ.</p>}
        </section>
      )}
    </div>
  )
}
