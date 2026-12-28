'use client'
import { useState } from 'react'
import { FIELD, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { decrypt, encrypt } from '@/lib/aes'

/** Encrypt or decrypt text with a password, on this device. */
export function AesTool() {
  const [text, setText] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [result, setResult] = useState<{ action: 'encrypt' | 'decrypt'; text: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const ready = !!text.trim() && !!password && !busy

  async function run(action: 'encrypt' | 'decrypt') {
    setBusy(true)
    setResult(null)
    setError('')
    // Let the button show its state first: making the key takes a moment on phones.
    await new Promise((r) => setTimeout(r, 30))
    try {
      setResult({ action, text: await (action === 'encrypt' ? encrypt : decrypt)(text, password) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        spellCheck={false}
        placeholder="Enter text to encrypt or decrypt..."
        aria-label="Text"
        className="w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent"
      />
      <div className="flex gap-2">
        <input
          type={visible ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={FIELD}
        />
        <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label="Show password" className={`w-16 shrink-0 ${QUIET}`}>{visible ? 'Hide' : 'Show'}</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => run('encrypt')} disabled={!ready} className={PRIMARY}>Encrypt</button>
        <button type="button" onClick={() => run('decrypt')} disabled={!ready} className={SECONDARY}>Decrypt</button>
      </div>
      <p className="text-xs text-fg/60">Runs on this device, nothing is sent anywhere. There is no way to recover a forgotten password.</p>
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}
      {result && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-xs text-fg/70">{result.action === 'encrypt' ? 'Encrypted' : 'Decrypted'}</h2>
            <button type="button" onClick={() => copy(result.text)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Copied' : 'Copy'}</button>
          </div>
          <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm text-fg">{result.text}</pre>
        </section>
      )}
    </div>
  )
}
