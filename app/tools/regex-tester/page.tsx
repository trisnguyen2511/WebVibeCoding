'use client'
import { useEffect, useMemo, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { MAX_MATCHES, REGEX_FLAGS, segments, type RegexFlag, type RegexJob, type RegexMatch, type RegexResult } from '@/lib/regex-run'

const TIME_LIMIT = 1500

const EXAMPLES: { name: string; pattern: string; flags: RegexFlag[]; text: string }[] = [
  { name: 'Email', pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', flags: ['g'], text: 'Liên hệ an.nguyen@example.com hoặc support+vn@mail.example.vn' },
  { name: 'SĐT Việt Nam', pattern: '(?:\\+84|0)(?:[ .-]?\\d){9}\\b', flags: ['g'], text: 'Gọi 0901234567, 090 123 4567 hoặc +84 901.234.567' },
  { name: 'Ngày', pattern: '(?<ngay>\\d{1,2})[/-](?<thang>\\d{1,2})[/-](?<nam>\\d{4})', flags: ['g'], text: 'Từ 28/12/2026 đến 6-2-2027' },
  { name: 'Link', pattern: 'https?:\\/\\/[^\\s<>"]+', flags: ['g', 'i'], text: 'Xem https://example.com/a?b=1 và http://example.org' },
  { name: 'Chữ tiếng Việt', pattern: '\\p{L}+', flags: ['g', 'u'], text: 'Nguyễn Văn An 1990 ở Đà Nẵng' },
]

const CHEATSHEET = [
  { pattern: '.', desc: 'Any character except newline' },
  { pattern: '\\d', desc: 'Digit [0-9]' },
  { pattern: '\\w', desc: 'Word char [a-zA-Z0-9_], no accents' },
  { pattern: '\\p{L}', desc: 'Any letter, accents included (needs u)' },
  { pattern: '\\s', desc: 'Whitespace' },
  { pattern: '^', desc: 'Start of string/line' },
  { pattern: '$', desc: 'End of string/line' },
  { pattern: '*', desc: '0 or more' },
  { pattern: '+', desc: '1 or more' },
  { pattern: '?', desc: '0 or 1 (optional)' },
  { pattern: '{n,m}', desc: 'Between n and m times' },
  { pattern: '(abc)', desc: 'Capture group' },
  { pattern: '(?<x>abc)', desc: 'Named group' },
  { pattern: '(?:abc)', desc: 'Non-capture group' },
  { pattern: 'a|b', desc: 'a or b' },
  { pattern: '[abc]', desc: 'Character class' },
  { pattern: '[^abc]', desc: 'Negated class' },
]

const FLAG_HELP: Record<RegexFlag, string> = {
  g: 'all matches', i: 'ignore case', m: '^ and $ match each line', s: 'dot matches newline', u: 'Unicode',
}

const NONE: RegexMatch[] = []

interface Answer { job: RegexJob; result: RegexResult | null; slow: boolean }

/** Matches off the main thread and gives up on patterns that would hang the page. */
function useRegex(job: RegexJob): Answer {
  const [state, setState] = useState<Answer | null>(null)
  useEffect(() => {
    if (!job.pattern) return
    let worker: Worker | null = null
    let giveUp: ReturnType<typeof setTimeout> | undefined
    const start = setTimeout(() => {
      worker = new Worker(new URL('../../../workers/regex.worker.ts', import.meta.url))
      worker.onmessage = (e: MessageEvent<RegexResult>) => { clearTimeout(giveUp); setState({ job, result: e.data, slow: false }) }
      giveUp = setTimeout(() => { worker?.terminate(); setState({ job, result: null, slow: true }) }, TIME_LIMIT)
      worker.postMessage(job)
    }, 80)
    return () => { clearTimeout(start); clearTimeout(giveUp); worker?.terminate() }
  }, [job])
  // Until the next answer arrives the previous one stays up, drawn over the text it was made for.
  return job.pattern && state ? state : { job, result: null, slow: false }
}

const LABEL = 'text-xs uppercase tracking-widest text-fg/60'
const CARD = 'rounded-xl border border-border bg-surface p-4'
const SMALL_BTN = 'min-h-[36px] rounded-lg border border-border bg-background px-3 text-xs text-fg/70 transition-colors hover:border-accent/40 hover:text-fg'

export default function RegexTesterPage() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState<RegexFlag[]>(['g'])
  const [text, setText] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [replacement, setReplacement] = useState('')
  const [showCheat, setShowCheat] = useState(false)
  const { copied, copy } = useCopyToClipboard()

  const flagText = REGEX_FLAGS.filter((f) => flags.includes(f)).join('')
  const job = useMemo(() => ({ pattern, flags: flagText, text, replacement }), [pattern, flagText, text, replacement])
  const { job: shown, result, slow } = useRegex(job)

  const matches = result?.matches ?? NONE
  const pieces = useMemo(() => segments(shown.text, matches), [shown.text, matches])
  const error = result?.error ?? (slow ? 'Stopped: this pattern takes too long on this text. Nested repeats like (a+)+ are the usual cause.' : null)

  const toggleFlag = (f: RegexFlag) => setFlags((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]))

  return (
    <ToolShell name="Regex Tester" icon=".*" description="Test regular expressions with live match highlighting">
      <div className="mx-auto max-w-2xl space-y-4 [font-variant-ligatures:none]">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 select-none font-mono text-sm text-fg/60">/</span>
            <input
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="pattern"
              aria-label="Regex pattern"
              aria-invalid={error !== null}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={`min-h-[44px] w-full rounded-xl border bg-surface pl-7 pr-4 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 ${error ? 'border-red-500' : 'border-border focus:border-accent'}`}
            />
          </div>
          <div className="flex gap-1.5">
            {REGEX_FLAGS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => toggleFlag(f)}
                aria-pressed={flags.includes(f)}
                aria-label={`Flag ${f}: ${FLAG_HELP[f]}`}
                title={FLAG_HELP[f]}
                className={`h-11 w-11 rounded-xl border font-mono text-sm font-bold transition-colors ${flags.includes(f) ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border bg-surface text-fg/60 hover:text-fg'}`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="font-mono text-xs leading-relaxed text-red-500">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg/60">Examples</span>
          {EXAMPLES.map((ex) => (
            <button key={ex.name} type="button" onClick={() => { setPattern(ex.pattern); setFlags(ex.flags); if (!text || EXAMPLES.some((x) => x.text === text)) setText(ex.text) }} className={SMALL_BTN}>
              {ex.name}
            </button>
          ))}
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Enter test string..."
          aria-label="Test string"
          spellCheck={false}
          className="block w-full resize-y rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/45 focus:border-accent"
        />

        {text && (
          <section className={CARD}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className={LABEL}>Preview</h2>
              <p className="font-mono text-xs text-fg/70" role="status">
                {result && !result.error && (result.more ? `first ${MAX_MATCHES} matches` : `${matches.length} match${matches.length === 1 ? '' : 'es'}`)}
              </p>
            </div>
            <p className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-fg">
              {pieces.map((s, i) => (s.match === null
                ? <span key={i}>{s.text}</span>
                : <mark key={i} className={`rounded-sm text-fg ${s.text === '' ? 'border-l-2 border-accent bg-transparent' : s.match % 2 ? 'bg-accent/25' : 'bg-accent/45'}`}>{s.text}</mark>))}
            </p>
          </section>
        )}

        {matches.length > 0 && (
          <section className={CARD}>
            <h2 className={`mb-3 ${LABEL}`}>Matches</h2>
            <ol className="max-h-60 space-y-2.5 overflow-y-auto">
              {matches.slice(0, 200).map((m, i) => (
                <li key={i} className="flex gap-3 font-mono text-xs leading-relaxed">
                  <span className="w-7 shrink-0 text-right text-fg/60">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <span className="break-all text-accent-soft">{m.value || '(empty)'}</span>
                    <span className="ml-2 text-fg/60">@{m.index}</span>
                    {m.groups.length > 0 && (
                      <dl className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
                        {m.groups.map((g, j) => (
                          <div key={j} className="flex gap-1.5"><dt className="text-fg/60">{g.name}</dt><dd className="break-all text-fg">{g.value ?? '—'}</dd></div>
                        ))}
                      </dl>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {matches.length > 200 && <p className="mt-2 text-xs text-fg/60">Showing the first 200.</p>}
          </section>
        )}

        {replacing && (
          <section className={CARD}>
            <label className="block">
              <span className={LABEL}>Replace with</span>
              <input
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="$1, $<name>, $& — empty removes the match"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="mt-2 min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 font-mono text-sm text-fg outline-none placeholder:text-fg/45 focus:border-accent"
              />
            </label>
            {text && result && !result.error && (
              <>
                <p className="mt-3 max-h-60 overflow-y-auto whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-fg" data-testid="replaced">{result.replaced}</p>
                <button type="button" onClick={() => copy(result.replaced)} className={`mt-3 ${SMALL_BTN}`}>{copied ? 'Copied' : 'Copy result'}</button>
              </>
            )}
          </section>
        )}

        <div className="flex gap-2">
          <button type="button" onClick={() => setReplacing((v) => !v)} aria-expanded={replacing} className={SMALL_BTN}>Replace</button>
          <button type="button" onClick={() => setShowCheat((v) => !v)} aria-expanded={showCheat} className={SMALL_BTN}>Cheatsheet</button>
        </div>
        {showCheat && (
          <div className={`grid gap-x-6 gap-y-1.5 sm:grid-cols-2 ${CARD}`}>
            {CHEATSHEET.map(({ pattern: p, desc }) => (
              <div key={p} className="flex gap-3 text-xs">
                <code className="w-20 shrink-0 font-mono text-accent-soft">{p}</code>
                <span className="text-fg/70">{desc}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  )
}
