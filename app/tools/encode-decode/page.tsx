'use client'
import { useMemo, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { decodeBase64, encodeBase64 } from '@/lib/base64'

type Tab = 'base64' | 'url' | 'jwt' | 'aes'

type Mode = 'encode' | 'decode'

/** Two-way text converter: the result follows the input as you type. */
function ConvertTab({ convert, placeholders, invalid }: {
  convert: Record<Mode, (s: string) => string>
  placeholders: Record<Mode, string>
  invalid: string
}) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<Mode>('encode')
  const { copied, copy } = useCopyToClipboard()

  const { output, error } = useMemo(() => {
    if (!input) return { output: '', error: '' }
    try { return { output: convert[mode](input), error: '' } } catch { return { output: '', error: invalid } }
  }, [input, mode, convert, invalid])

  // Feed the result back in, the other way round.
  const swap = () => {
    if (output) setInput(output)
    setMode(mode === 'encode' ? 'decode' : 'encode')
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(['encode', 'decode'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
            className={`min-h-[40px] rounded-lg border px-4 text-sm font-medium transition-colors capitalize ${mode === m ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border bg-surface text-fg/70 hover:text-fg'}`}>
            {m}
          </button>
        ))}
        <button onClick={swap} disabled={!output} aria-label="Use result as input, other way round"
          className="ml-auto min-h-[40px] rounded-lg border border-border bg-surface px-4 text-sm text-fg/70 transition-colors hover:text-fg disabled:opacity-40">
          ⇅ Swap
        </button>
      </div>
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={5} spellCheck={false}
        aria-label="Input" placeholder={placeholders[mode]}
        className="w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent" />
      {error && <p role="alert" className="font-mono text-xs text-red-500">{error}</p>}
      {output && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-fg/60">{output.length} characters</span>
            <button onClick={() => copy(output)}
              className="min-h-[36px] rounded-lg border border-border bg-background px-3 text-xs text-fg/70 hover:text-fg">
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>
          <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm text-fg">{output}</pre>
        </div>
      )}
    </div>
  )
}

const BASE64 = { encode: encodeBase64, decode: decodeBase64 }
const BASE64_HINT = { encode: 'Enter text to encode...', decode: 'Enter Base64 or Base64URL to decode...' }
const URL_CODEC = { encode: encodeURIComponent, decode: (s: string) => decodeURIComponent(s.trim()) }
const URL_HINT = { encode: 'Enter text to URL-encode...', decode: 'Enter encoded string to decode...' }

/** Standard JWT time claims as readable local times. */
function jwtTimes(claims: Record<string, unknown>): [string, string][] {
  return ([['iat', 'Issued'], ['nbf', 'Valid from'], ['exp', 'Expires']] as const).flatMap(([key, label]) => {
    const v = claims[key]
    return typeof v === 'number' ? [[label, new Date(v * 1000).toLocaleString('vi-VN')] as [string, string]] : []
  })
}

function JwtTab() {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<{ header: string; payload: string; expired: boolean | null; times: [string, string][] } | null>(null)
  const [error, setError] = useState('')

  const decode = () => {
    setError('')
    setResult(null)
    const parts = input.trim().replace(/^Bearer\s+/i, '').split('.')
    if (parts.length !== 3) { setError('Not a valid JWT (expected 3 parts separated by .)'); return }
    try {
      const decodeB64 = (s: string) => JSON.stringify(JSON.parse(decodeBase64(s)), null, 2)
      const header = decodeB64(parts[0])
      const payload = decodeB64(parts[1])
      const parsed = JSON.parse(payload)
      const expired = parsed.exp ? Date.now() / 1000 > parsed.exp : null
      setResult({ header, payload, expired, times: jwtTimes(parsed) })
    } catch {
      setError('Failed to decode JWT parts')
    }
  }

  return (
    <div className="space-y-4">
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={3}
        placeholder="Paste JWT token here..." aria-label="JWT token"
        className="w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-xs text-fg outline-none placeholder-muted focus:border-accent" />
      <button onClick={decode}
        className="rounded-xl bg-accent px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent/80">
        Decode JWT
      </button>
      {error && <p className="font-mono text-xs text-red-400">{error}</p>}
      {result && (
        <div className="space-y-3">
          {result.expired !== null && (
            <div className={`rounded-lg border px-4 py-2 text-sm font-medium ${result.expired ? 'border-red-500/40 bg-red-500/10 text-red-400' : 'border-green-500/40 bg-green-500/10 text-green-400'}`}>
              {result.expired ? '⚠ Token is expired' : 'Not expired (signature is not checked here)'}
            </div>
          )}
          {result.times.length > 0 && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 rounded-xl border border-border bg-surface p-4 text-sm">
              {result.times.map(([label, time]) => (
                <div key={label} className="contents"><dt className="text-fg/60">{label}</dt><dd className="font-mono text-fg">{time}</dd></div>
              ))}
            </dl>
          )}
          {[['Header', result.header], ['Payload', result.payload]].map(([label, val]) => (
            <div key={label} className="rounded-xl border border-border bg-surface p-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-widest text-fg/60">{label}</p>
              <pre className="font-mono text-sm text-fg overflow-x-auto">{val}</pre>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AesTab() {
  const [text, setText] = useState('')
  const [password, setPassword] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { copied, copy } = useCopyToClipboard()

  const run = async (action: 'encrypt' | 'decrypt') => {
    if (!text.trim() || !password.trim()) return
    setLoading(true)
    setResult(null)
    setError(null)
    try {
      const res = await fetch('/api/encrypt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, text, password }),
      })
      const data = await res.json()
      if (data.error) setError(data.error)
      else setResult(data.result)
    } catch {
      setError('Network error — please try again')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4}
        placeholder="Enter text to encrypt or decrypt..." aria-label="Text"
        className="w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder-muted focus:border-accent" />
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-fg outline-none placeholder-muted focus:border-accent" />
      <div className="flex gap-3">
        <button onClick={() => run('encrypt')} disabled={loading || !text.trim() || !password.trim()}
          className="flex-1 rounded-xl bg-accent py-3 font-display font-semibold text-white transition-colors hover:bg-accent/80 disabled:opacity-40">
          Encrypt
        </button>
        <button onClick={() => run('decrypt')} disabled={loading || !text.trim() || !password.trim()}
          className="flex-1 rounded-xl border border-accent/40 py-3 font-display font-semibold text-accent-soft transition-colors hover:bg-accent/10 disabled:opacity-40">
          Decrypt
        </button>
      </div>
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">{error}</div>
      )}
      {result && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface p-4">
          <p className="break-all font-mono text-sm text-fg">{result}</p>
          <button onClick={() => copy(result)} className="shrink-0 text-xs text-fg/60 hover:text-accent-soft">
            {copied ? '✓' : 'Copy'}
          </button>
        </div>
      )}
    </div>
  )
}

export default function EncodeDecodePage() {
  const [tab, setTab] = useState<Tab>('base64')
  const tabs: { id: Tab; label: string }[] = [
    { id: 'base64', label: 'Base64' },
    { id: 'url', label: 'URL' },
    { id: 'jwt', label: 'JWT' },
    { id: 'aes', label: 'AES' },
  ]

  return (
    <ToolShell name="Encode / Decode" icon="⇄" description="Base64, URL encoding, JWT decoding, and AES-256 encryption">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex gap-1 rounded-xl border border-border bg-surface p-1">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${tab === t.id ? 'bg-accent/20 text-accent-soft' : 'text-fg/60 hover:text-fg'}`}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'base64' && <ConvertTab key="base64" convert={BASE64} placeholders={BASE64_HINT} invalid="Not valid Base64 text" />}
        {tab === 'url' && <ConvertTab key="url" convert={URL_CODEC} placeholders={URL_HINT} invalid="Not valid URL encoding" />}
        {tab === 'jwt' && <JwtTab />}
        {tab === 'aes' && <AesTab />}
      </div>
    </ToolShell>
  )
}
