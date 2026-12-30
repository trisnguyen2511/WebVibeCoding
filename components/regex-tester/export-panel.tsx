'use client'
import { useMemo, useState } from 'react'
import { QUIET, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { exportRegex, type ExportLang } from '@/lib/regex-export'

const LANGS = [['js', 'JS'], ['python', 'Python'], ['go', 'Go'], ['java', 'Java'], ['php', 'PHP']] as const

/** The pattern as a snippet for another language, with what that language does differently. */
export function ExportPanel({ pattern, flags }: { pattern: string; flags: string }) {
  const [lang, setLang] = useState<ExportLang>('js')
  const { copied, copy } = useCopyToClipboard()
  const out = useMemo(() => exportRegex(lang, pattern, flags), [lang, pattern, flags])

  if (!pattern) return <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-fg/60">Nhập một mẫu để lấy đoạn code dùng ngay trong dự án.</p>

  return (
    <div className="space-y-3">
      <Switch label="Ngôn ngữ" value={lang} options={LANGS} onChange={setLang} />
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-1 flex min-h-[40px] items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-fg">{{ js: 'JavaScript', python: 'Python', go: 'Go', java: 'Java', php: 'PHP' }[lang]}</h2>
          <button type="button" onClick={() => copy(out.code)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy code'}</button>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-fg [tab-size:2]" data-testid="export-code">{out.code}</pre>
        {out.notes.length > 0 && (
          <ul className="mt-3 space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-400 [[data-theme=light]_&]:text-amber-700" data-testid="export-notes">
            {out.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
      </section>
    </div>
  )
}
