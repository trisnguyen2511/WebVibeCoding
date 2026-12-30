'use client'
import { useEffect, useMemo, useState } from 'react'
import { ExplainPanel } from '@/components/regex-tester/explain-panel'
import { ExportPanel } from '@/components/regex-tester/export-panel'
import { LibrarySheet } from '@/components/regex-tester/library-sheet'
import { MatchesPanel } from '@/components/regex-tester/matches-panel'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, FOCUS, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { FLAG_NOTES, friendlyRegexError } from '@/lib/regex-explain'
import { REGEX_LIBRARY, type LibraryPattern } from '@/lib/regex-library'
import { MAX_MATCHES, REGEX_FLAGS, segments, type RegexFlag, type RegexJob, type RegexMatch, type RegexResult } from '@/lib/regex-run'
import { MAX_SAVED_TEXT, REGEX_STATE_KEY, cleanFlags, fromQuery, parseSaved, serializeState, shareUrl } from '@/lib/regex-share'

const TIME_LIMIT = 1500

const TABS = [['matches', 'Kết quả'], ['explain', 'Giải thích'], ['replace', 'Thay thế'], ['code', 'Code']] as const
type Tab = (typeof TABS)[number][0]

/** One tap away, without opening the library. */
const QUICK = ['vn-mobile', 'email', 'date-vn', 'url'].flatMap((id) => REGEX_LIBRARY.filter((p) => p.id === id))
const isSample = (text: string) => REGEX_LIBRARY.some((p) => p.sample === text)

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

const AREA = 'block w-full resize-y rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent'
const HINT = 'rounded-2xl border border-dashed border-border p-5 text-center text-sm text-fg/60'

export default function RegexTesterPage() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState('g')
  const [text, setText] = useState('')
  const [replacement, setReplacement] = useState('')
  const [tab, setTab] = useState<Tab>('matches')
  const [library, setLibrary] = useState(false)
  /** A library pattern was picked while the person's own text was in the box: its sample is offered, not forced. */
  const [offer, setOffer] = useState<LibraryPattern | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [linkNote, setLinkNote] = useState('')
  const { copied, copy } = useCopyToClipboard()
  const { copied: linkCopied, copy: copyLink } = useCopyToClipboard(2500)

  // A link wins over what was left here last time. Once read it is taken out of the address,
  // so a later reload brings back what the person went on to type, not the link's pattern again.
  useEffect(() => {
    let saved = fromQuery(window.location.search)
    if (saved) window.history.replaceState(window.history.state, '', window.location.pathname)
    try { saved ??= parseSaved(localStorage.getItem(REGEX_STATE_KEY)) } catch { /* storage blocked */ }
    if (saved) { setPattern(saved.pattern); setFlags(saved.flags); setText(saved.text); setReplacement(saved.replacement) }
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (!loaded) return
    const later = setTimeout(() => {
      try { localStorage.setItem(REGEX_STATE_KEY, serializeState({ pattern, flags, text, replacement })) } catch { /* storage full or blocked */ }
    }, 300)
    return () => clearTimeout(later)
  }, [loaded, pattern, flags, text, replacement])

  const job = useMemo(() => ({ pattern, flags, text, replacement }), [pattern, flags, text, replacement])
  const { job: shown, result, slow } = useRegex(job)

  const matches = result?.matches ?? NONE
  const pieces = useMemo(() => segments(shown.text, matches), [shown.text, matches])
  const error = result?.error
    ? friendlyRegexError(result.error)
    : slow ? 'Đã dừng: mẫu này chạy quá lâu trên văn bản này. Thường là do lặp lồng nhau kiểu (a+)+.' : null

  const toggleFlag = (f: RegexFlag) => setFlags(cleanFlags(flags.includes(f) ? flags.replace(f, '') : flags + f))

  function pick(p: LibraryPattern) {
    setPattern(p.pattern)
    setFlags(p.flags)
    const own = text !== '' && !isSample(text)
    if (!own) setText(p.sample)
    setOffer(own ? p : null)
    setLibrary(false)
  }

  function share() {
    const { url, textDropped } = shareUrl(window.location.origin + window.location.pathname, { pattern, flags, text })
    setLinkNote(textDropped ? 'Văn bản thử dài quá nên link chỉ mang theo mẫu và cờ.' : '')
    void copyLink(url)
  }

  function clearAll() {
    setPattern(''); setFlags('g'); setText(''); setReplacement(''); setOffer(null); setLinkNote('')
  }

  const waiting = !pattern ? 'Nhập một mẫu ở trên, hoặc mở Thư viện mẫu để chọn sẵn.'
    : error ? 'Sửa mẫu ở trên để xem kết quả.'
    : !text ? 'Nhập văn bản thử để xem mẫu khớp ở đâu.'
    : !result ? 'Đang tìm…'
    : matches.length === 0 ? 'Không khớp chỗ nào trong văn bản thử.'
    : null

  return (
    <ToolShell name="Regex Tester" icon=".*" description="Thử regex, giải thích mẫu, thư viện mẫu Việt Nam">
      <div className="mx-auto max-w-2xl space-y-4 [font-variant-ligatures:none]">
        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="relative">
            <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 select-none font-mono text-sm text-fg/60">/</span>
            <input
              value={pattern}
              onChange={(e) => { setPattern(e.target.value); setOffer(null) }}
              placeholder="mẫu regex, ví dụ \d{6}"
              aria-label="Mẫu regex"
              aria-invalid={error !== null}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              className={`${FIELD} pl-7 pr-16 font-mono ${error ? '!border-red-500' : ''}`}
            />
            <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 max-w-[3.5rem] -translate-y-1/2 select-none truncate font-mono text-sm text-accent-soft">/{flags}</span>
          </div>
          {error && <p role="alert" className="mt-2 text-xs leading-relaxed text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}

          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="group" aria-label="Cờ">
            {REGEX_FLAGS.map((f) => {
              const on = flags.includes(f)
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => toggleFlag(f)}
                  aria-pressed={on}
                  aria-label={`Cờ ${f}: ${FLAG_NOTES[f].note}`}
                  title={FLAG_NOTES[f].note}
                  className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-1.5 text-left transition-colors ${FOCUS} ${on ? 'border-accent bg-accent/15' : 'border-border bg-background hover:border-accent/40'}`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold ${on ? 'bg-accent text-white' : 'bg-overlay/[0.06] text-fg/60'}`}>{f}</span>
                  <span className={`min-w-0 text-xs leading-tight ${on ? 'text-fg' : 'text-fg/70'}`}>{FLAG_NOTES[f].label}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setLibrary(true)} className={`min-h-[40px] rounded-full bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent/85 ${FOCUS}`}>
              Thư viện mẫu <span className="font-mono font-normal opacity-80">{REGEX_LIBRARY.length}</span>
            </button>
            {QUICK.map((p) => (
              <button key={p.id} type="button" onClick={() => pick(p)} className={`min-h-[40px] rounded-full border border-border bg-background px-3.5 text-xs text-fg/70 transition-colors hover:border-accent/40 hover:text-fg ${FOCUS}`}>
                {{ 'vn-mobile': 'SĐT', email: 'Email', 'date-vn': 'Ngày', url: 'Link' }[p.id] ?? p.name}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="mb-2 flex min-h-[28px] items-center justify-between gap-3">
            <label htmlFor="regex-text" className="font-display text-base font-semibold text-fg">Văn bản thử</label>
            <span className="font-mono text-xs text-fg/60">{text.length.toLocaleString('vi-VN')} ký tự</span>
          </div>
          <textarea
            id="regex-text"
            value={text}
            onChange={(e) => { setText(e.target.value); setOffer(null) }}
            rows={5}
            placeholder="Dán hoặc gõ văn bản cần kiểm tra…"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className={AREA}
          />
          {text.length > MAX_SAVED_TEXT && <p className="mt-2 text-xs text-fg/60">Văn bản dài quá nên lần sau mở lại sẽ không còn; mẫu và cờ vẫn được nhớ.</p>}
          {offer && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-fg/60">
              Đang giữ văn bản của bạn.
              <button type="button" onClick={() => { setText(offer.sample); setOffer(null) }} className={`min-h-[40px] font-medium text-accent-soft underline-offset-2 hover:underline ${FOCUS}`}>Dùng văn bản mẫu của “{offer.name}”</button>
            </p>
          )}
          {text && pattern && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-fg/60">
                <span>Tô sáng chỗ khớp</span>
                <span className="font-mono" role="status">
                  {result && !result.error && (result.more ? `${MAX_MATCHES} kết quả đầu` : `${matches.length} kết quả`)}
                </span>
              </div>
              <p className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-background p-3.5 font-mono text-sm leading-relaxed text-fg" data-testid="preview">
                {pieces.map((s, i) => (s.match === null
                  ? <span key={i}>{s.text}</span>
                  : <mark key={i} className={`rounded-sm text-fg ${s.text === '' ? 'border-l-2 border-accent bg-transparent' : s.match % 2 ? 'bg-accent/25' : 'bg-accent/45'}`}>{s.text}</mark>))}
              </p>
            </div>
          )}
        </section>

        <Switch label="Xem" value={tab} options={TABS} onChange={setTab} />

        {tab === 'matches' && <MatchesPanel matches={matches} more={result?.more ?? false} waiting={waiting} />}

        {tab === 'explain' && <ExplainPanel pattern={pattern} flags={flags} />}

        {tab === 'replace' && (
          <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <label className="block">
              <span className="mb-1.5 block font-display text-base font-semibold text-fg">Thay bằng</span>
              <input
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="$1, $<tên>, $& · để trống là xoá chỗ khớp"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className={`${FIELD} font-mono`}
              />
            </label>
            <p className="mt-1.5 text-xs text-fg/60">
              <span className="font-mono text-fg/70">$1</span> là nhóm 1, <span className="font-mono text-fg/70">$&lt;tên&gt;</span> là nhóm có tên, <span className="font-mono text-fg/70">$&amp;</span> là cả chỗ khớp.{!flags.includes('g') && ' Chưa bật cờ g nên chỉ chỗ khớp đầu tiên được thay.'}
            </p>
            {pattern && text && result && !result.error ? (
              <>
                <div className="mt-3 flex min-h-[40px] items-center justify-between gap-3">
                  <h2 className="text-xs text-fg/70">Sau khi thay</h2>
                  <button type="button" onClick={() => copy(result.replaced)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy'}</button>
                </div>
                <p className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-background p-3.5 font-mono text-sm leading-relaxed text-fg" data-testid="replaced">{result.replaced}</p>
              </>
            ) : (
              <p className={`mt-3 ${HINT}`}>{waiting ?? 'Nhập mẫu và văn bản thử để xem kết quả thay thế.'}</p>
            )}
          </section>
        )}

        {tab === 'code' && <ExportPanel pattern={pattern} flags={flags} />}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={share} disabled={!pattern} className={SECONDARY}>{linkCopied ? '✓ Đã copy link' : 'Copy link'}</button>
          <button type="button" onClick={clearAll} disabled={!pattern && !text && !replacement} className={SECONDARY}>Xoá hết</button>
        </div>
        {linkCopied && linkNote && <p className="text-center text-xs text-fg/60" role="status">{linkNote}</p>}
        <p className="text-center text-xs text-fg/60">Chạy ngay trên máy bạn. Mẫu và văn bản thử được nhớ lại cho lần sau.</p>
      </div>

      {library && <LibrarySheet onPick={pick} onClose={() => setLibrary(false)} />}
    </ToolShell>
  )
}
