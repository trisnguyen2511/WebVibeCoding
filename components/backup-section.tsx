'use client'
import { useRef, useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { applyBackup, backupText, collectBackup, readBackup } from '@/lib/backup'
import { formatReleaseDate } from '@/lib/app-changelog'
import { saveFile } from '@/lib/save-file'

const BUTTON =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent'

export function BackupSection() {
  const input = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleSave() {
    const backup = collectBackup(localStorage)
    if (!backup.labels.length) return setNote({ ok: false, text: 'Chưa có dữ liệu nào để sao lưu.' })
    const file = new File([backupText(backup)], `webvibecoding-${backup.date}.json`, { type: 'application/json' })
    if (await saveFile(file)) setNote({ ok: true, text: `Đã sao lưu: ${backup.labels.join(', ')}.` })
  }

  async function handleRestore(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so picking the same file again still counts
    if (!file) return
    const backup = readBackup(await file.text().catch(() => ''))
    if (!backup) return setNote({ ok: false, text: 'File này không phải bản sao lưu của app, hoặc đã hỏng.' })
    const names = backup.labels.join(', ')
    const from = backup.date ? ` ngày ${formatReleaseDate(backup.date)}` : ''
    if (!window.confirm(`Khôi phục bản sao lưu${from}?\n\nDữ liệu hiện có của ${names} trên máy này sẽ bị thay thế.`)) return
    setNote(
      applyBackup(localStorage, backup)
        ? { ok: true, text: `Đã khôi phục: ${names}.` }
        : { ok: false, text: 'Bộ nhớ trình duyệt không đủ chỗ. Dữ liệu cũ vẫn giữ nguyên.' },
    )
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-display text-sm font-semibold text-fg">Sao lưu &amp; khôi phục</h2>
      <p className="mt-0.5 text-xs text-fg/70">
        Chuyển dữ liệu sang máy khác bằng một file. Không gồm Private Chat, game, mật khẩu và token.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={handleSave} className={BUTTON}><Download size={15} aria-hidden /> Sao lưu</button>
        <button type="button" onClick={() => input.current?.click()} className={BUTTON}><Upload size={15} aria-hidden /> Khôi phục</button>
        <input ref={input} type="file" accept=".json,application/json" onChange={handleRestore} className="hidden" aria-label="Chọn file sao lưu" />
      </div>
      <p role="status" className={`text-xs ${note ? 'mt-3' : ''} ${note?.ok ? 'text-fg/80' : 'text-red-400 [[data-theme=light]_&]:text-red-700'}`}>{note?.text}</p>
    </section>
  )
}
