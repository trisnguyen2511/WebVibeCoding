'use client'
import { FOCUS, Sheet } from '@/components/tool-ui'
import type { Heading, TextStats } from '@/lib/markdown'

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-background px-3 py-2">
      <dd className="font-mono text-lg font-semibold tabular-nums text-fg">{value.toLocaleString('vi-VN')}</dd>
      <dt className="text-xs text-fg/70">{label}</dt>
    </div>
  )
}

/** The headings of the note as a list to jump from, with the counts of the note above it. */
export function OutlineSheet({ headings, stats, onGo, onClose }: { headings: Heading[]; stats: TextStats; onGo: (index: number) => void; onClose: () => void }) {
  const top = headings.reduce((n, h) => Math.min(n, h.level), 6)
  return (
    <Sheet title="Mục lục" onClose={onClose}>
      <dl className="mb-4 grid grid-cols-2 gap-2">
        <Figure value={stats.words} label="từ" />
        <Figure value={stats.minutes} label="phút đọc" />
        <Figure value={stats.chars} label="ký tự" />
        <Figure value={stats.lines} label="dòng" />
      </dl>
      {headings.length === 0 ? (
        <p className="text-sm text-fg/70">Ghi chú chưa có tiêu đề nào. Bắt đầu một dòng bằng <code className="rounded bg-overlay/[0.08] px-1.5 py-0.5 font-mono text-xs text-fg">#</code> hoặc bấm nút tiêu đề trên thanh công cụ, mục lục sẽ hiện ở đây.</p>
      ) : (
        <nav aria-label="Mục lục">
          <ol className="-mx-2">
            {headings.map((h, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onGo(i)}
                  style={{ paddingLeft: `${0.625 + (h.level - top) * 0.875}rem` }}
                  className={`flex min-h-[40px] w-full items-center rounded-lg pr-2.5 text-left transition-colors hover:bg-overlay/[0.06] ${FOCUS} ${h.level === top ? 'text-sm font-medium text-fg' : 'text-sm text-fg/80'}`}
                >
                  <span className="min-w-0 break-words py-1.5">{h.text || 'Tiêu đề trống'}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </Sheet>
  )
}
