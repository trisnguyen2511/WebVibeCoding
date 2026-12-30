'use client'
import { useMemo } from 'react'
import { FLAG_NOTES, explainRegex } from '@/lib/regex-explain'

const CHEATSHEET: [string, string][] = [
  ['.', 'một ký tự bất kỳ, trừ xuống dòng'],
  ['\\d', 'chữ số 0–9'],
  ['\\w', 'chữ không dấu, số hoặc _'],
  ['\\p{L}', 'chữ cái, kể cả có dấu (cần cờ u)'],
  ['\\s', 'khoảng trắng'],
  ['\\b', 'ranh giới từ'],
  ['^  $', 'đầu và cuối chuỗi (hoặc dòng, với cờ m)'],
  ['*', 'lặp 0 lần trở lên'],
  ['+', 'lặp 1 lần trở lên'],
  ['?', 'có hoặc không'],
  ['{n,m}', 'lặp từ n đến m lần'],
  ['+?  *?', 'lặp nhưng lấy ít nhất có thể'],
  ['(abc)', 'nhóm, ghi nhớ phần khớp'],
  ['(?<ten>abc)', 'nhóm có tên'],
  ['(?:abc)', 'nhóm chỉ để gom'],
  ['a|b', 'a hoặc b'],
  ['[abc]', 'một trong các ký tự a, b, c'],
  ['[^abc]', 'một ký tự không phải a, b, c'],
  ['[a-z]', 'một ký tự từ a đến z'],
  ['(?=abc)', 'phía sau phải là abc'],
  ['(?!abc)', 'phía sau không được là abc'],
  ['(?<=abc)', 'phía trước phải là abc'],
  ['\\1', 'lặp lại đoạn nhóm 1 đã khớp'],
  ['\\.', 'dấu chấm thật (thêm \\ trước ký tự đặc biệt)'],
]

/** The pattern read piece by piece, then the flags, then a reference table. */
export function ExplainPanel({ pattern, flags }: { pattern: string; flags: string }) {
  const tokens = useMemo(() => explainRegex(pattern, flags), [pattern, flags])
  const unknown = tokens.some((t) => t.kind === 'unknown' || t.group === 'unknown')

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-fg">Đọc mẫu từng phần</h2>
        {tokens.length === 0 ? (
          <p className="text-sm text-fg/60">Nhập một mẫu ở trên, hoặc chọn trong Thư viện mẫu, để xem từng phần của nó nghĩa là gì.</p>
        ) : (
          <ol className="divide-y divide-border">
            {tokens.map((t, i) => {
              const odd = t.kind === 'unknown' || t.group === 'unknown'
              return (
                <li key={i} className="flex items-baseline gap-3 py-2" style={{ paddingLeft: `${Math.min(t.depth, 5) * 12}px` }}>
                  <code className={`max-w-[45%] shrink-0 break-all rounded-md px-1.5 py-0.5 font-mono text-sm ${odd ? 'bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700' : 'bg-accent/15 text-accent-soft'}`}>
                    {t.raw.replace(/ /g, '␣').replace(/\n/g, '↵').replace(/\t/g, '⇥')}
                  </code>
                  <span className={`min-w-0 flex-1 text-sm leading-relaxed ${odd ? 'text-amber-400 [[data-theme=light]_&]:text-amber-700' : 'text-fg/80'}`}>{t.note}</span>
                </li>
              )
            })}
          </ol>
        )}
        {unknown && <p className="mt-3 text-xs text-fg/60">Phần tô vàng là chỗ công cụ không chắc nghĩa, nên không đoán thay bạn.</p>}
        {flags && (
          <dl className="mt-4 space-y-1.5 border-t border-border pt-3">
            {Array.from(flags).filter((f) => f in FLAG_NOTES).map((f) => (
              <div key={f} className="flex items-baseline gap-3 text-sm">
                <dt className="shrink-0 font-mono text-accent-soft">cờ {f}</dt>
                <dd className="min-w-0 text-fg/80">{FLAG_NOTES[f].note}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <details className="group rounded-2xl border border-border bg-surface">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 text-sm font-medium text-fg/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 sm:px-5 [&::-webkit-details-marker]:hidden">
          Bảng tra nhanh
          <span aria-hidden className="text-fg/60 transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <dl className="grid gap-x-6 gap-y-2 px-4 pb-4 sm:grid-cols-2 sm:px-5 sm:pb-5">
          {CHEATSHEET.map(([p, desc]) => (
            <div key={p} className="flex items-baseline gap-3 text-xs">
              <dt className="w-24 shrink-0 whitespace-pre font-mono text-accent-soft">{p}</dt>
              <dd className="min-w-0 text-fg/70">{desc}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}
