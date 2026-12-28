'use client'
import { useEffect, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { HASH_ALGORITHMS, hashAll, matchHash, type HashAlgorithm, type HashSet } from '@/lib/hash'

const MAX_FILE_MB = 200
const FIELD = 'w-full rounded-xl border border-border bg-surface font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent'

export default function HashPage() {
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [hashes, setHashes] = useState<HashSet | null>(null)
  const [expected, setExpected] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Recomputes as you type; a newer input always wins over a slower older one.
  useEffect(() => {
    let stale = false
    setError(null)
    if (!file && !text) {
      setHashes(null)
      setBusy(false)
      return
    }
    setBusy(true)
    ;(file ? file.arrayBuffer().then((b) => new Uint8Array(b)) : Promise.resolve(new TextEncoder().encode(text)))
      .then(hashAll)
      .then((h) => { if (!stale) setHashes(h) })
      .catch((e: unknown) => {
        if (stale) return
        setHashes(null)
        setError(e instanceof Error ? e.message : 'Không tính được hash')
      })
      .finally(() => { if (!stale) setBusy(false) })
    return () => { stale = true }
  }, [text, file])

  const pickFile = (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`File quá lớn — tối đa ${MAX_FILE_MB} MB`)
      return
    }
    setFile(f)
  }

  const match = hashes && expected.trim() ? matchHash(hashes, expected) : null

  return (
    <ToolShell name="Hash Generator" icon="#" description="MD5, SHA-1, SHA-256, SHA-512 for text and files">
      <div className="mx-auto max-w-2xl space-y-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files[0]) }}
          className={`rounded-xl ${dragging ? 'ring-2 ring-accent' : ''}`}
        >
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm text-fg">{file.name}</p>
                <p className="mt-0.5 font-mono text-xs text-fg/60">{file.size.toLocaleString('vi-VN')} bytes</p>
              </div>
              <button type="button" onClick={() => setFile(null)} className="min-h-[36px] shrink-0 rounded-lg border border-border px-3 text-xs text-fg/70 transition-colors hover:text-fg">
                Bỏ file
              </button>
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter text to hash..."
              aria-label="Text to hash"
              rows={4}
              className={`block resize-y p-4 ${FIELD}`}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <input ref={fileRef} type="file" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = '' }} />
          <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[40px] rounded-lg border border-border bg-surface px-4 text-xs font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg">
            Chọn file
          </button>
          <p className="text-xs text-fg/60">hoặc kéo thả vào ô trên. Tính ngay trên máy bạn, không gửi đi đâu.</p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">{error}</div>
        )}

        <div aria-busy={busy} className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {HASH_ALGORITHMS.map((alg) => (
            <HashRow key={alg} algorithm={alg} value={hashes?.[alg] ?? null} matched={match === alg} />
          ))}
        </div>

        {hashes && (
          <div>
            <input
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="Dán checksum cần đối chiếu..."
              aria-label="Checksum to compare"
              autoComplete="off"
              spellCheck={false}
              className={`px-4 py-3 ${FIELD}`}
            />
            {expected.trim() && (
              <p role="status" className={`mt-2 text-sm ${match ? 'text-emerald-500' : 'text-red-500'}`}>
                {match ? `✓ Khớp ${match.toUpperCase()}` : '✕ Không khớp hash nào ở trên'}
              </p>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  )
}

function HashRow({ algorithm, value, matched }: { algorithm: HashAlgorithm; value: string | null; matched: boolean }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className={`flex items-center gap-3 py-2.5 pl-4 pr-2 ${matched ? 'bg-emerald-500/10' : ''}`}>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs text-fg/60">{algorithm.toUpperCase()}</p>
        <p className={`mt-0.5 break-all font-mono text-[13px] leading-5 ${value ? 'text-fg' : 'text-fg/30'}`}>{value ?? '—'}</p>
      </div>
      <button
        type="button"
        disabled={!value}
        onClick={() => value && copy(value)}
        aria-label={`Copy ${algorithm.toUpperCase()}`}
        className="min-h-[40px] w-16 shrink-0 rounded-lg text-xs text-fg/70 transition-colors hover:text-accent-soft disabled:opacity-0"
      >
        {copied ? '✓' : 'Copy'}
      </button>
    </div>
  )
}
