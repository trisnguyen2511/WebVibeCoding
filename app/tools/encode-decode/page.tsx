'use client'
import { useMemo, useState } from 'react'
import { AesTool } from '@/components/aes-tool'
import { ToolShell } from '@/components/tool-shell'
import { Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { decodeBase64, encodeBase64 } from '@/lib/base64'

const TABS = [['base64', 'Base64'], ['url', 'URL'], ['jwt', 'JWT'], ['aes', 'AES']] as const
type Tab = (typeof TABS)[number][0]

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
        <button onClick={swap} disabled={!output} title="Use the result as input, the other way round"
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

interface Jwt { header: string; payload: string; expired: boolean | null; times: [string, string][] }

/** Reads a token without checking its signature. Throws text for the user. */
function readJwt(token: string): Jwt {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.')
  if (parts.length !== 3) throw new Error('Not a JWT: it should be 3 parts separated by dots')
  try {
    const [header, claims] = parts.slice(0, 2).map((part) => JSON.parse(decodeBase64(part)) as Record<string, unknown>)
    return {
      header: JSON.stringify(header, null, 2),
      payload: JSON.stringify(claims, null, 2),
      expired: typeof claims.exp === 'number' ? Date.now() / 1000 > claims.exp : null,
      times: jwtTimes(claims),
    }
  } catch {
    throw new Error('This token is damaged: a part of it is not readable')
  }
}

function JwtTab() {
  const [input, setInput] = useState('')
  const { result, error } = useMemo<{ result: Jwt | null; error: string }>(() => {
    if (!input.trim()) return { result: null, error: '' }
    try { return { result: readJwt(input), error: '' } } catch (e) { return { result: null, error: e instanceof Error ? e.message : '' } }
  }, [input])

  return (
    <div className="space-y-4">
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={5} spellCheck={false}
        placeholder="Paste JWT token here..." aria-label="JWT token"
        className="w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-xs leading-6 text-fg outline-none placeholder:text-fg/50 focus:border-accent" />
      {error && <p role="alert" className="text-xs text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}
      {result && (
        <div className="space-y-3">
          {result.expired !== null && (
            <div className={`rounded-lg border px-4 py-2 text-sm font-medium ${result.expired ? 'border-red-500/40 bg-red-500/10 text-red-400 [[data-theme=light]_&]:text-red-700' : 'border-green-500/40 bg-green-500/10 text-green-400 [[data-theme=light]_&]:text-green-700'}`}>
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

export default function EncodeDecodePage() {
  const [tab, setTab] = useState<Tab>('base64')
  return (
    <ToolShell name="Encode / Decode" icon="⇄" description="Base64, URL encoding, JWT decoding, and AES-256 encryption">
      <div className="mx-auto max-w-2xl space-y-6">
        <Switch label="Format" value={tab} options={TABS} onChange={setTab} />
        {tab === 'base64' && <ConvertTab key="base64" convert={BASE64} placeholders={BASE64_HINT} invalid="Not valid Base64 text" />}
        {tab === 'url' && <ConvertTab key="url" convert={URL_CODEC} placeholders={URL_HINT} invalid="Not valid URL encoding" />}
        {tab === 'jwt' && <JwtTab />}
        {tab === 'aes' && <AesTool />}
      </div>
    </ToolShell>
  )
}
